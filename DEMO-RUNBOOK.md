# Demo Runbook

Use the deterministic mock mode so the demo does not depend on a model response. Each video clip can use a fresh CLI session.

For a full 4–5 minute Task 1 narration script, see [task1/TASK1-VIDEO-SCRIPT.md](task1/TASK1-VIDEO-SCRIPT.md).

## Task 1: Order Approval (R3)

1. Run `npm run dev`.
2. Enter: `Order a veg sandwich and a coffee to my room.`
3. Show the proposal with room, items, total, and allergen notice.
4. Approve with `y`; show the confirmed order response.

## Task 1: Both Specialists (R5)

1. Start a fresh `npm run dev` session.
2. Enter: `I check out at 7 am tomorrow, can I get breakfast ready?`
3. Show the booking and kitchen information in one reply, including the 07:00 breakfast start and a clarification asking what items to prepare. No order should be placed.

## Task 1: Request Limit

1. Run `npm run demo:limits`.
2. Show the first model call accepted and the next call stopped with the per-agent limit message.
3. The same guard is used by actual orchestrator and specialist model calls and is covered by `task1/test/limits.test.ts`.

## Task 2: Incident Routing

1. Import the workflow and configure the Google Sheets and model credentials as described in `task2/README.md`.
2. Run a checkout/payment failure and show the selected team, first action, and a real incident-history match.
3. Run a catalog/search case and show the different directory-backed team choice.
4. For retry exhaustion, temporarily force an invalid team in agent output or alter the test prompt, then show the final manual-routing response after two retries.

Recording the videos requires a configured n8n instance and is a manual step.