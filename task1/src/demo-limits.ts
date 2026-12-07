import { RequestLimits } from "./limits.js";

const limits = new RequestLimits(1, 1, 1);
limits.consumeModelCall("orchestrator");
console.log("Model call 1 accepted.");

try {
  limits.consumeModelCall("orchestrator");
} catch (error) {
  console.log(error instanceof Error ? error.message : String(error));
}
