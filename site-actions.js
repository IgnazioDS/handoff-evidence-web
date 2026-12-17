import { inspectPublicSample } from "./samples.js";

export function registerActions(actions) {
  actions.register({
    name: "review_sample",
    description: "Recheck a public example ZIP locally. Select reference for the original or changed for the follow-up. Returns manifest findings with expected and computed SHA-256 values, sizes, and a verdict for each attachment. This read only sees public examples.",
    effect: "read",
    inputSchema: {
      type: "object",
      properties: { sample: { type: "string", enum: ["reference", "changed"], description: "Which public ZIP to check." } },
      required: ["sample"],
      additionalProperties: false,
    },
    execute: ({ sample }) => inspectPublicSample(sample),
  });
}
