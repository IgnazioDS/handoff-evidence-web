import { unzipSync } from "./vendor/fflate.mjs";

export const MAX_ARCHIVE_BYTES = 40 * 1024 * 1024;
const MAX_MANIFEST_BYTES = 1024 * 1024;
const MAX_FILES = 400;
const ATTACHMENT = /^attachments\/[^/\\\u0000-\u001f\u007f]+$/u;
const HASH = /^[a-f0-9]{64}$/;
const validPath = (path) => typeof path === "string" && path.length <= 512
  && ATTACHMENT.test(path) && !/\/\.{1,2}$/.test(path);

async function sha256(bytes) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function readFiles(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 22 || bytes.byteLength > MAX_ARCHIVE_BYTES) {
    throw new Error("Choose an Issue Handoff Pack ZIP up to 40 MB.");
  }
  const paths = new Set();
  let declaredSize = 0;
  try {
    const files = unzipSync(bytes, {
      filter(entry) {
        const { name, compression, size, originalSize } = entry;
        if (paths.has(name) || paths.size >= MAX_FILES + 2) throw new Error("The ZIP has duplicate paths or too many files.");
        if (compression !== 0 || !Number.isSafeInteger(size) || size < 0 || size !== originalSize
          || (name !== "manifest.json" && name !== "index.html" && !validPath(name))) {
          throw new Error("Choose an uncompressed ZIP exported by Issue Handoff Pack.");
        }
        declaredSize += size;
        if (declaredSize > bytes.byteLength || (name === "manifest.json" && size > MAX_MANIFEST_BYTES)) {
          throw new Error("The ZIP declares invalid file sizes.");
        }
        paths.add(name);
        return true;
      },
    });
    if (paths.size && [...paths].reduce((sum, path) => sum + files[path].length, 0) !== declaredSize) {
      throw new Error("The ZIP is incomplete.");
    }
    return { files, paths };
  } catch (error) {
    if (error instanceof Error && !error.code) throw error;
    throw new Error("The file could not be read as a handoff ZIP.");
  }
}

function parseManifest(bytes) {
  if (!bytes) throw new Error("The ZIP is missing its manifest.");
  let manifest;
  try {
    manifest = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new Error("The manifest is not valid UTF-8 JSON.");
  }
  const valid = manifest?.version === 1 && Array.isArray(manifest.files) && manifest.files.length <= MAX_FILES;
  if (!valid) throw new Error("This handoff manifest version or file list is unsupported.");
  return manifest;
}

function issueInfo(issue) {
  const clean = (value) => typeof value === "string" ? value.slice(0, 200) : "";
  return { key: clean(issue?.key), summary: clean(issue?.summary) };
}

export async function inspectArchive(bytes) {
  const { files, paths } = readFiles(bytes);
  if (!paths.has("index.html")) throw new Error("The ZIP is missing its issue overview.");
  const manifest = parseManifest(files["manifest.json"]);
  const declared = new Set();
  const attachments = [];
  for (const [index, item] of manifest.files.entries()) {
    if (!item || !validPath(item.path) || declared.has(item.path) || !Number.isSafeInteger(item.bytes)
      || item.bytes < 0 || item.bytes > MAX_ARCHIVE_BYTES || typeof item.sha256 !== "string" || !HASH.test(item.sha256)) {
      throw new Error(`The manifest contains an invalid attachment record at row ${index + 1}.`);
    }
    declared.add(item.path);
    const file = files[item.path];
    const observed = file ? { bytes: file.length, sha256: await sha256(file) } : null;
    const status = !observed ? "missing" : observed.bytes === item.bytes && observed.sha256 === item.sha256 ? "verified" : "changed";
    attachments.push({ path: item.path, status, expected: { bytes: item.bytes, sha256: item.sha256 }, observed });
  }
  for (const path of paths) {
    if (!validPath(path) || declared.has(path)) continue;
    const file = files[path];
    attachments.push({ path, status: "unexpected", expected: null, observed: { bytes: file.length, sha256: await sha256(file) } });
  }
  const verified = attachments.filter(({ status }) => status === "verified").length;
  return {
    version: 1,
    issue: issueInfo(manifest.issue),
    archiveSha256: await sha256(bytes),
    counts: { attachments: attachments.length, verified, attention: attachments.length - verified },
    attachments,
  };
}
