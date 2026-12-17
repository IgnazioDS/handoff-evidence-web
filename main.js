import { inspectArchive, MAX_ARCHIVE_BYTES } from "./evidence.js";
import { inspectPublicSample } from "./samples.js";
import { boot } from "./runtime/index.js";

const byId = (id) => document.getElementById(id);
const elements = {
  archive: byId("archive"), issue: byId("issue"), status: byId("state"), results: byId("results"),
  tableBody: byId("attachments"), download: byId("receipt"), buttons: [...document.querySelectorAll("button[data-sample]")],
};
const verdicts = { verified: "Verified", changed: "Changed", missing: "Missing", unexpected: "Unlisted" };
let latest = null;

function node(tag, value) {
  const element = document.createElement(tag);
  if (value !== undefined) element.textContent = value;
  return element;
}

function hashEvidence(attachment) {
  const details = node("details");
  details.append(node("summary", "Compare hashes"));
  for (const [label, value] of [["Manifest", attachment.expected], ["Computed", attachment.observed]]) {
    const line = node("p");
    line.append(node("strong", label), node("code", value ? `${value.sha256} (${value.bytes} B)` : "No entry"));
    details.append(line);
  }
  return details;
}

function render(report) {
  latest = report;
  elements.issue.textContent = [report.issue.key, report.issue.summary, report.tool ? "Public sample reviewed by the browser tool" : ""].filter(Boolean).join(" · ");
  byId("attachment-count").textContent = report.counts.attachments;
  byId("verified-count").textContent = report.counts.verified;
  byId("attention-count").textContent = report.counts.attention;
  byId("archive-digest").textContent = report.archiveSha256;
  elements.tableBody.replaceChildren();
  for (const attachment of report.attachments) {
    const row = node("tr");
    const path = node("th", attachment.path.replace(/^attachments\//, ""));
    path.setAttribute("scope", "row");
    const result = node("td");
    const badge = node("span", verdicts[attachment.status]);
    badge.className = `badge ${attachment.status}`;
    result.append(badge);
    const comparison = node("td");
    comparison.append(hashEvidence(attachment));
    row.append(path, result, comparison);
    elements.tableBody.append(row);
  }
  const { attachments, attention } = report.counts;
  elements.status.className = `state ${attention ? "attention" : "success"}`;
  elements.status.textContent = attachments === 0 ? "This handoff contains no attachments."
    : attention === 0 ? "All attachments match the manifest."
      : `${attention} ${attention === 1 ? "attachment needs" : "attachments need"} attention.`;
  elements.results.hidden = false;
  elements.download.disabled = false;
}

async function reviewSample(sample) {
  const engine = await browserAgent;
  if (!engine) {
    const checked = await inspectPublicSample(sample);
    if (!checked.ok) throw new Error(checked.reason);
    return checked.report;
  }
  const scope = { base: engine.top.base, network: engine.top.network.name };
  const action = engine.actions.catalog(scope).find(({ name, effect }) => name === "review_sample" && effect === "read");
  if (!action) throw new Error("The public sample tool is unavailable.");
  const plan = engine.actions.prepare({ kind: "action", action: action.ref, arguments: { sample } });
  const [receipt] = await engine.actions.execute(plan, async () => true, crypto.randomUUID());
  if (receipt.status !== "succeeded") throw new Error(receipt.error || "The public sample could not be reviewed.");
  if (!receipt.result.ok) throw new Error(receipt.result.reason);
  const { report } = receipt.result;
  return { ...report, tool: { name: action.name, sample, status: receipt.status, requestId: receipt.requestId } };
}

async function review(inspect) {
  latest = null;
  elements.issue.textContent = "";
  elements.results.hidden = true;
  elements.download.disabled = true;
  elements.archive.disabled = true;
  for (const button of elements.buttons) button.disabled = true;
  elements.status.className = "state";
  elements.status.textContent = "Checking the archive…";
  try {
    render(await inspect());
  } catch (error) {
    elements.status.className = "state attention";
    elements.status.textContent = error instanceof Error ? error.message : "Unable to review this ZIP.";
  } finally {
    elements.archive.disabled = false;
    for (const button of elements.buttons) button.disabled = false;
  }
}

elements.archive.addEventListener("change", () => {
  const [file] = elements.archive.files;
  if (!file) return;
  review(async () => {
    if (file.size > MAX_ARCHIVE_BYTES) throw new Error("Choose an Issue Handoff Pack ZIP up to 40 MB.");
    return inspectArchive(new Uint8Array(await file.arrayBuffer()));
  });
});

for (const button of elements.buttons) {
  button.addEventListener("click", () => {
    elements.archive.value = "";
    review(() => reviewSample(button.dataset.sample));
  });
}

elements.download.addEventListener("click", () => {
  if (!latest) return;
  const receipt = new Blob([JSON.stringify(latest, null, 2)], { type: "application/json" });
  const objectUrl = URL.createObjectURL(receipt);
  const link = node("a");
  link.href = objectUrl;
  link.download = "handoff-evidence.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 5_000);
});

async function bootAgent() {
  try {
    const originUrl = new URL("./", import.meta.url);
    const { engine } = await boot("#agent-app", { originUrl: originUrl.href, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", originUrl).href });
    byId("assistant-status").textContent = "Browser agent ready. Choose a provider in AI model settings to chat.";
    return engine;
  } catch (error) {
    byId("assistant-status").textContent = "The browser agent could not load. The ZIP verifier remains available.";
    console.error(error);
    return null;
  }
}

const browserAgent = bootAgent();
