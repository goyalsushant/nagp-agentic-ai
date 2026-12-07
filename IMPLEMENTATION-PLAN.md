# NAGP Agentic-AI Assignment: Implementation Plan

## Scope and Starting Point

Implement both tasks from the assignment:

1. A TypeScript multi-agent Hostel Concierge with an MCP server, Booking and Kitchen specialists, trusted guest context, human approval, limits, and session memory.
2. An n8n Smart Incident Response workflow with redaction, enrichment, Google Sheets tools, bounded retries, validation, and a human-readable response.

The workspace currently contains the assignment PDF but no source code, project setup, tests, or repository instructions. All hostel and incident data will be fictional. No live booking, ordering, payment, or customer data integrations are in scope.

## Proposed Architecture

### Task 1: Hostel Concierge

- **Application shell:** TypeScript Node.js application, initially CLI-friendly for easy demos and repeatable tests.
- **Orchestrator:** The only guest-facing agent and the only owner of the chat history. It classifies requests, asks for missing details, delegates with complete instructions, and combines specialist results.
- **Specialists:** Booking and Kitchen are invoked by the orchestrator as tools. Each specialist is an MCP client and has only its own code-allow-listed tools.
- **MCP server:** Hosts the business tools and receives trusted guest ID and room context from the application. Model-generated arguments and guest text cannot override identity or room.
- **Approval and state:** Graph orchestration with checkpointed interrupts. Approval-gated tools pause the whole conversation, show a concrete proposal, and resume only after approve/reject.
- **Business rules:** Deterministic functions validate booking eligibility, kitchen hours, menu stock, order quantities, and context ownership before mutation.

### Task 2: Incident Response

- **Workflow:** Importable n8n JSON, beginning with a Manual Trigger.
- **Data sources:** Google Sheets tabs for Team Directory and Incident History, queried by distinct agent tools.
- **Guardrails:** Code nodes redact sensitive text and derive severity/urgency. Post-agent validators check exact directory values, history IDs, severity/action compatibility, and tone.
- **Retries:** Validation feedback is returned to the agent for at most two retries. Exhaustion produces a clear manual-routing result.

## Workflows

### Concierge Request and Approval Flow

```mermaid
flowchart TD
    A[Guest message plus trusted session identity] --> B[Orchestrator reads session history]
    B --> C{Request clear and in scope?}
    C -->|No details missing| D[Ask a clarifying question]
    C -->|Out of scope| E[Polite refusal]
    C -->|Clear| F{Choose specialist}
    F -->|Booking| G[Booking specialist]
    F -->|Kitchen| H[Kitchen specialist]
    F -->|Both| I[Call both specialists]
    G --> J[Own MCP tools and deterministic rules]
    H --> K[Own MCP tools and deterministic rules]
    I --> J
    I --> K
    J --> L{Approval required?}
    K --> L
    L -->|No| M[Return confirmed read/result]
    L -->|Yes| N[Pause graph and show proposal]
    N --> O{Guest decision}
    O -->|Reject| P[Record rejection; do not mutate]
    O -->|Approve| Q[Resume and execute validated action]
    Q --> R[Specialist confirms result]
    M --> S[Orchestrator composes faithful reply]
    P --> S
    R --> S
    D --> T[Save conversation history]
    E --> T
    S --> T
```

**Request limits:** Start per-agent model-call and per-tool/per-specialist counters for each guest turn. Check the relevant counter before every model/tool invocation. When a budget is exhausted, stop that turn and return a clear limit message. Keep session history separate from per-turn counters.

**Approval invariant:** A proposal is not an executed action. Only after explicit approval and a successful specialist/tool confirmation may the orchestrator state that check-in, checkout, or an order occurred. A rejection is relayed plainly.

### Incident Routing Workflow

```mermaid
flowchart TD
    A[Manual Trigger: incident fields] --> B[Code: redact email, phone, long/token-like strings]
    B --> C[Code or Set: derive severity_hint and urgency]
    C --> D[AI Agent: sanitized context and derived values]
    D --> E[Team Directory Google Sheets tool]
    D --> F{Symptoms plausibly match history?}
    F -->|Yes| G[Incident History Google Sheets tool]
    F -->|No| H[No history lookup; report no match]
    G --> I[Agent proposes team, contact, first action, severity, incident ID]
    H --> I
    I --> J[Validate team/contact/ID/severity/action/tone]
    J -->|Valid| K[Format concise front-desk response]
    J -->|Invalid, retries remain| L[Return validation feedback to agent]
    L --> D
    J -->|Invalid after two retries| M[Manual routing required]
```

**Enrichment thresholds (initial proposal; document in README and tune with sample cases):**

- `severity_hint = high` when a large customer count is reported (for example, 100+), or a critical payment/checkout failure is widespread; `medium` for a smaller multi-customer impact; otherwise `low`.
- `urgency = new` for a very recent report (under 15 minutes), `ongoing` for 15-60 minutes, and `prolonged` after 60 minutes.
- Do not let low derived severity weaken an obviously urgent symptom. High severity must not result in “just monitor” or equivalent.

### Build and Delivery Flow

```mermaid
flowchart LR
    A[Scaffold TypeScript project] --> B[Add mock data and deterministic business rules]
    B --> C[Add MCP server and tool allow-lists]
    C --> D[Add specialists, orchestrator, limits, and approval interrupts]
    D --> E[Run unit tests and R1-R7 traces]
    E --> F[Build n8n workflow JSON and sheet setup]
    F --> G[Import and test with configured n8n/Google credentials]
    G --> H[Finalize README, design note, traces, and demo run sheets]
    H --> I[Record requested videos manually]
```

## Tools and Dependencies

### Local Task 1 Development

- Node.js LTS and npm.
- TypeScript with strict compiler settings.
- `@modelcontextprotocol/server` and `@modelcontextprotocol/client` (official MCP TypeScript SDK v2 split packages) for the MCP server and specialist clients.
- LangGraph.js for orchestration, state/checkpointing, and interrupt/resume approval flow.
- Zod for validating model arguments, tool inputs, and outputs.
- Vitest for unit and integration tests.
- An LLM provider SDK selected once credentials/model access are available; load secrets from environment variables, never commit them.
- Optional `.env.example` containing variable names and placeholders only.

### Task 2 External Setup

- n8n Cloud or self-hosted instance with an AI Agent node and Code/Set/IF/loop-capable nodes.
- LLM credentials configured in n8n.
- Google account and Google Sheets credentials configured in n8n.
- A spreadsheet with `Team Directory` and `Incident History` tabs, first-row headers matching the workflow's expected columns.
- Export/import the workflow JSON after validating it against the target n8n version.

## Data and Trust Boundaries

### Task 1 Mock Data

- Guests/bookings: 4-6 records with ID, name, room, check-in, checkout, and status. Include checked-out and future-arrival cases.
- Menu: 6-8 items with ID, name, price, allergens, and stock. Include one zero-stock item and at least one peanut-containing item.
- Kitchen hours: opening/closing times by meal period.
- Inject the current clock so hours and date-dependent behavior are deterministic in tests.

The app supplies guest identity and room in trusted context. Neither the model nor typed guest messages may select another user's booking or room. A request to view room 204 while signed in as room 305 must be denied, not treated as an ordinary lookup.

### Task 2 Sheet Data

- Team Directory is the source of truth for exact team names, ownership, symptoms, on-call contact, and escalation channel.
- Incident History is the source of truth for allowed incident IDs, symptoms, resolving team, cause, and resolution.
- The agent must say when no matching incident is found and must not invent IDs, teams, contacts, or past resolutions.

## Suggested Repository Layout

```text
.
├── IMPLEMENTATION-PLAN.md
├── README.md
├── DESIGN-NOTE.md
├── package.json
├── tsconfig.json
├── .env.example
├── task1/
│   ├── data/
│   │   ├── guests.json
│   │   ├── menu.json
│   │   └── kitchen-hours.json
│   ├── src/
│   │   ├── agents/
│   │   │   ├── orchestrator.ts
│   │   │   ├── booking-specialist.ts
│   │   │   └── kitchen-specialist.ts
│   │   ├── approval/policy.ts
│   │   ├── mcp/
│   │   │   ├── server.ts
│   │   │   └── clients.ts
│   │   ├── graph.ts
│   │   ├── limits.ts
│   │   ├── domain/
│   │   └── cli.ts
│   ├── test/
│   └── traces/
└── task2/
    ├── README.md
    ├── data/
    └── workflows/incident-response.json
```

## Implementation Checklist

### Phase 1: Project and Domain Foundation

- [x] Initialize TypeScript, npm scripts, strict type checking, and test runner.
- [x] Add fictional JSON data and schemas.
- [x] Implement deterministic booking and kitchen rules as plain functions behind tool-facing interfaces.
- [x] Test booking status eligibility, missing bookings, kitchen hours, stock, allergens, and invalid input.

### Phase 2: MCP and Specialist Isolation

- [x] Implement the MCP server with booking and kitchen read/action tools.
- [x] Implement distinct MCP clients and explicit code allow-lists for Booking and Kitchen.
- [x] Pass guest ID/room through trusted context and validate room ownership in tool implementations.
- [x] Test tool discovery/invocation isolation in both directions and the room-204 denial case.

### Phase 3: Orchestration, Memory, and Approvals

- [x] Implement the orchestrator as the only conversational agent and maintain per-session message history.
- [x] Implement complete delegated instructions, single-specialist and dual-specialist routing, clarifying questions, and out-of-scope responses.
- [x] Add per-agent model-call and per-tool/per-specialist per-request limits.
- [x] Add code-enforced approval policy and pause/resume behavior for checkout/check-in and kitchen orders.
- [x] Test approve, reject, invalid actions, tool errors, limit exhaustion, truthful reporting, and follow-up memory.

### Phase 4: Assignment Evidence and Docs

- [x] Run and save traces for R1-R7 with logged-in guest context for room 305.
- [x] Cover both-specialist R5 and blocked room-204 R6 explicitly.
- [x] Write README setup/run/test instructions and a one-page design note answering the assignment questions.
- [x] Add demo run sheets for R3 approval, R5 dual delegation, and a request limit stopping repeated calls.

### Phase 5: n8n Workflow

- [x] Create workflow JSON with Manual Trigger inputs: `error_summary`, optional `specific_error`, `users_affected`, `minutes_since_start`.
- [x] Add sensitive-data redaction before any LLM node and document patterns/limitations.
- [x] Derive `severity_hint` and `urgency` with documented thresholds.
- [x] Configure Team Directory and Incident History Google Sheets tools with distinct descriptions and correct headers.
- [x] Prompt the agent to consult history for plausible matches, cite real IDs/team when matched, and state clearly when no match exists.
- [x] Validate exact primary team and contact, incident ID (`None` or real ID), high-severity action, and severity/tone alignment.
- [x] Implement no more than two retries, then return a clear manual-routing response.
- [x] Format the final output as concise readable guidance, not raw JSON.
- [ ] Import and run against a live n8n instance to test payment failure, duplicate-charge history match, catalog/search issue, no-history match, retry success, and retry exhaustion.

### Phase 6: Final Verification and Demo

- [x] Add/run formatting and lint scripts; typecheck and all tests pass.
- [x] Run R1-R7 and inspect traces for truthful action reporting and identity isolation.
- [ ] Import and run the n8n workflow with configured credentials and both sheet tabs.
- [x] Check that no secrets or real personal data appear in fixtures, traces, or exports.
- [ ] Record the requested videos: Task 1 R3, R5, and a limit stop; Task 2 demo as required by the submission.

## Acceptance Criteria

- Each specialist can access only its own MCP tools; tests prove both directions.
- Guest identity and room come exclusively from trusted application context.
- Risky actions suspend the conversation and cannot execute without explicit approval.
- Rejections, failures, and limits are clearly reported; no action is claimed without confirmation.
- Orchestrator remembers the session and correctly handles follow-ups and cross-domain questions.
- n8n uses sheet-backed values for team/contact and history evidence, validates outputs, and stops after two retries with a manual-routing result.
- All required traces, README, design note, workflow export, and demo materials are accounted for.

## Prerequisites and Out-of-Scope Items

- Required before live end-to-end runs: Node.js/npm, an LLM provider credential, n8n access, Google Sheets access, configured n8n credentials, and manual video recording.
- Credentials and credential IDs remain local/configured in the relevant tools; do not commit secrets.
- The project can implement and test mock data locally, but it cannot create external accounts, configure private credentials, or record the videos on the user's behalf.
- No production hostel system, real customer data, real ordering/payment service, or production deployment is planned.
