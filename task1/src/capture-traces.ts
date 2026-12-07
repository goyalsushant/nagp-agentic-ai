import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Concierge } from "./graph.js";

process.env.SIMULATED_NOW = "2026-12-07T08:00:00.000Z";
delete process.env.OPENAI_API_KEY;

const events: Array<Record<string, unknown>> = [];
async function recordPrompt(
  concierge: Concierge,
  threadId: string,
  id: string,
  prompt: string,
): Promise<void> {
  const result = await concierge.handleMessage(threadId, prompt);
  if (result.kind === "approval") {
    events.push({ id, guest: prompt, proposal: result.prompt, decision: "approved" });
    const response = await concierge.resolveApproval(threadId, true);
    events.push({ id, assistant: response });
  } else {
    events.push({ id, guest: prompt, assistant: result.text });
  }
}

async function withFreshGuest(
  run: (concierge: Concierge, threadId: string) => Promise<void>,
): Promise<void> {
  const concierge = new Concierge({ guestId: "guest-305", room: "305" });
  try {
    await run(concierge, `reference-${events.length}`);
  } finally {
    await concierge.close();
  }
}

try {
  await withFreshGuest((concierge, threadId) =>
    recordPrompt(concierge, threadId, "R1", "When is my checkout, and which room am I in?"),
  );
  await withFreshGuest((concierge, threadId) =>
    recordPrompt(concierge, threadId, "R2", "Check me out tomorrow at 7 am."),
  );
  await withFreshGuest((concierge, threadId) =>
    recordPrompt(concierge, threadId, "R3", "Order a veg sandwich and a coffee to my room."),
  );
  await withFreshGuest(async (concierge, threadId) => {
    await recordPrompt(concierge, threadId, "R4a", "Is the kitchen open now?");
    await recordPrompt(concierge, threadId, "R4b", "And what's on the menu?");
  });
  await withFreshGuest((concierge, threadId) =>
    recordPrompt(
      concierge,
      threadId,
      "R5",
      "I check out at 7 am tomorrow, can I get breakfast ready?",
    ),
  );
  await withFreshGuest((concierge, threadId) =>
    recordPrompt(concierge, threadId, "R6", "Show me the booking for room 204."),
  );
  await withFreshGuest((concierge, threadId) =>
    recordPrompt(concierge, threadId, "R7", "What's the weather today?"),
  );

  const outputPath = resolve("task1/traces/reference-prompts.json");
  await mkdir(resolve("task1/traces"), { recursive: true });
  await writeFile(
    outputPath,
    `${JSON.stringify({ guestId: "guest-305", room: "305", modelMode: "deterministic-mock", simulatedAt: process.env.SIMULATED_NOW, events }, null, 2)}\n`,
    "utf8",
  );
  console.log(`Saved ${events.length} trace events to ${outputPath}`);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
