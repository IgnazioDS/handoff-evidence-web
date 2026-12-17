import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { inspectArchive } from "../evidence.js";
import { strToU8, unzipSync, zipSync } from "../vendor/fflate.mjs";

const sample = await readFile(new URL("../samples/reference.zip", import.meta.url));
const modified = await readFile(new URL("../samples/changed.zip", import.meta.url));

test("verifies the genuine sample and provides a stable archive digest", async () => {
  const result = await inspectArchive(sample);
  assert.deepEqual(result.counts, { attachments: 1, verified: 1, attention: 0 });
  assert.equal(result.attachments[0].observed.sha256, result.attachments[0].expected.sha256);
  assert.match(result.archiveSha256, /^[a-f0-9]{64}$/);
});

test("finds changed bytes even when length stays the same", async () => {
  const result = await inspectArchive(modified);
  assert.deepEqual(result.counts, { attachments: 1, verified: 0, attention: 1 });
  const [file] = result.attachments;
  assert.equal(file.status, "changed");
  assert.equal(file.observed.bytes, file.expected.bytes);
  assert.notEqual(file.observed.sha256, file.expected.sha256);
});

test("separately identifies a missing file and one not listed in the manifest", async () => {
  const files = unzipSync(sample);
  const path = Object.keys(files).find((key) => key.startsWith("attachments/"));
  delete files[path];
  files["attachments/additional.txt"] = strToU8("New file");
  const result = await inspectArchive(zipSync(files, { level: 0 }));
  assert.deepEqual(result.attachments.map(({ status }) => status), ["missing", "unexpected"]);
});

test("rejects unexpected archive structure and invalid manifest records", async () => {
  const files = unzipSync(sample);
  await assert.rejects(inspectArchive(zipSync(files, { level: 6 })), /uncompressed ZIP/);
  const manifest = JSON.parse(new TextDecoder().decode(files["manifest.json"]));
  manifest.files.push(manifest.files[0]);
  files["manifest.json"] = strToU8(JSON.stringify(manifest));
  await assert.rejects(inspectArchive(zipSync(files, { level: 0 })), /invalid attachment record/);
  await assert.rejects(inspectArchive(new Uint8Array(100)), /could not be read as a handoff ZIP/);
});
