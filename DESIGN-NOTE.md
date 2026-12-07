# Design Note: Hostel Concierge

_Draft for review and personalization before submission._

## Why an Orchestrator and Two Specialists?

The guest should have one coherent conversation, but booking policy and kitchen ordering have different data and safety rules. The orchestrator owns the session history, decides whether a request belongs to Booking, Kitchen, both, or neither, and sends each specialist a complete instruction. The specialist does not inherit the guest's chat history. Delegation is in `task1/src/graph.ts`; callable Booking and Kitchen specialist services are in `task1/src/agents/specialists.ts`. A single agent could answer a small mock demo, but separating specialists keeps each tool surface narrow and makes the approval and access rules easier to test independently.

## How Are Approval and Tool Access Enforced?

Approval is controlled by executable tool policy and a graph interrupt. Booking and Kitchen first validate and return a proposal. The conversation pauses before any mutation; only an explicit approval resumes the graph and calls the specialist's commit tool. The commit revalidates booking status, kitchen hours, and stock. Rejection produces no mutation. The model-visible tools are filtered by specialist allow-list, and code rejects cross-specialist calls. Guest ID and room are passed from trusted application context to each MCP server process; neither model output nor user text can replace them. A system prompt helps express expected behavior, but it is not an authorization boundary: models can misinterpret or ignore text. Code checks remain in force regardless of model output.

## How Were the Hard Cases Tested?

Vitest covers checked-in, booked, and checked-out booking rules; future arrival; another-room denial; closed kitchen; zero stock; allergen disclosure; order totals; MCP client/server startup; and both directions of specialist tool isolation. Conversation tests check approval pause/resume and rejection, dual delegation, follow-up history, request budgets, and that orders do not execute before approval. `task1/traces/reference-prompts.json` records R1-R7 with fictional room-305 context. n8n guard tests cover redaction, enrichment thresholds, invalid team/contact/incident IDs, high-severity downplay, and workflow wiring. The n8n export still needs import/run validation with a configured n8n instance and Google/LLM credentials.