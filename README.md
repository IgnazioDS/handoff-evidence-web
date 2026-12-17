# Handoff Evidence

Handoff Evidence reviews Issue Handoff Pack ZIPs in a browser. It matches each attachment’s byte count and SHA-256 against its manifest, reports changed, missing, and unlisted files, and exports a JSON receipt. A matching manifest does not prove who created the ZIP or whether Jira approved it.

## Try it without an account

1. Select **Reference handoff** and confirm the sample attachment verifies.
2. Select **Modified handoff** and expand **Compare hashes**. The byte count remains the same while the computed SHA-256 differs.
3. Use **Download receipt** to export the raw findings and the browser action receipt.
4. Choose your own Issue Handoff Pack ZIP if you have one. Uploaded files are processed in the page and are never available to the chat or the cross-site bridge.

The public sample buttons call the read-only sample tool through the Open Agentic Web runtime when it is available. The runtime validates the arguments and records the outcome. The guided tool does not invoke a model.

## Agent network

The public [`agent-manifest.json`](agent-manifest.json) advertises [`handoff_review`](handoff_review.network.json). The reviewer accesses real findings from `website_review_sample` and can delegate a two-pack comparison to a specialist. The same read-only action is available through the bridge for both public examples. Optional chat uses the visitor’s own provider and sends their chat and public sample findings to that provider. A provider key is needed for chat, and providers may charge for their inference.

## Develop and verify

```sh
npm start
npm test
```

Open `http://127.0.0.1:18766/`. To rebuild the JSON network and discovery files using the [official repository](https://github.com/cognizant-ai-labs/agentic-web) checked out locally:

```sh
node "$AGENTIC_WEB/skills/agentify-website/scripts/build_network.mjs" handoff_review.hocon --manifest agent-manifest.json
node "$AGENTIC_WEB/conformance/check_site.mjs" http://127.0.0.1:18766/ --local-site --scripted-only
```

The upstream conformance check drives Chromium and stands in for the model when run with `--scripted-only`. It still runs the published network and browser action. It does not test a real provider response. Public hosting must use HTTPS and serve the manifest and network with `Access-Control-Allow-Origin: *`.

The [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) browser runtime, assistant stylesheet, and development server are from commit `295c757a81b70408c2fc8dce4f69ebde1fa45461`. Runtime attribution is in [runtime/LICENSE.txt](runtime/LICENSE.txt). ZIP reading uses the browser edition of [fflate](https://github.com/101arrowz/fflate) 0.8.4 under its [MIT license](vendor/fflate-LICENSE.txt). Sample packs are from Issue Handoff Pack and contain synthetic content. The modified fixture changes one attachment byte without changing its manifest.
