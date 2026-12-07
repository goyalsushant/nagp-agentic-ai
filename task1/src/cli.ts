import "dotenv/config";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { Concierge } from "./graph.js";

const context = {
  guestId: process.env.GUEST_ID ?? "guest-305",
  room: process.env.GUEST_ROOM ?? "305",
};
const threadId = randomUUID();
const concierge = new Concierge(context);
const terminal = createInterface({ input: stdin, output: stdout });

try {
  console.log(`Sunrise Hostel Concierge (mock guest room ${context.room}). Type "exit" to quit.`);
  while (true) {
    const message = await terminal.question("You: ");
    if (message.trim().toLowerCase() === "exit") break;
    const result = await concierge.handleMessage(threadId, message);
    if (result.kind === "approval") {
      const answer = await terminal.question(`${result.prompt} Approve? [y/N] `);
      const approved = answer.trim().toLowerCase() === "y" || answer.trim().toLowerCase() === "yes";
      console.log(`Concierge: ${await concierge.resolveApproval(threadId, approved)}`);
    } else {
      console.log(`Concierge: ${result.text}`);
    }
  }
} finally {
  terminal.close();
  await concierge.close();
}
