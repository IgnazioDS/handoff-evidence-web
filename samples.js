import { inspectArchive } from "./evidence.js";

const examples = {
  reference: new URL("./samples/reference.zip", import.meta.url),
  changed: new URL("./samples/changed.zip", import.meta.url),
};

export async function inspectPublicSample(name) {
  if (!Object.hasOwn(examples, name)) return { ok: false, reason: "Choose the reference or changed sample." };
  const response = await fetch(examples[name]);
  if (!response.ok) return { ok: false, reason: "The public sample could not be loaded." };
  return { ok: true, source: name, report: await inspectArchive(new Uint8Array(await response.arrayBuffer())) };
}
