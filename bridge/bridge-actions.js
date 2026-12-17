import { registerActions as registerPublicEvidence } from "../site-actions.js";

// Every action here returns information from the site’s public example ZIPs only.
export function registerActions(actions) {
  registerPublicEvidence({
    register: (action) => actions.register({ ...action, callerOrigins: ["*"] }),
  });
}
