# NAGP Agentic-AI Assignment

This repository contains both assignment tasks. Hostel and incident examples use fictional data only.

## Github URL
https://github.com/goyalsushant/nagp-agentic-ai

## Task 1: Hostel Concierge

Requirements: Node.js 22.18+ and npm. The app uses the official MCP TypeScript SDK v2, LangGraph.js, Zod, Vitest, and an optional OpenAI-compatible model through LangChain.

```powershell
npm install
Copy-Item .env.example .env
npm test
npm run typecheck
npm run dev
```

The CLI starts with the mock logged-in guest `guest-305` in room 305. Enter a request, then answer `y` or `n` when a check-in, checkout, or kitchen order proposal requests approval. A future checkout is scheduled only after approval; the guest remains checked-in until the requested UTC time, and the mock applies it on a later booking read. This schedule is in-memory, not a durable job. The deterministic mock mode works without API credentials. To enable model-backed routing and specialist intent classification, set `OPENAI_API_KEY` and optionally `OPENAI_MODEL` in `.env`; model calls are capped in code. The provider does not receive identity or room as tool arguments, and domain tools validate the application-owned context.

Run the MCP server separately for inspection with trusted context configured:

```powershell
$env:GUEST_ID = "guest-305"
$env:GUEST_ROOM = "305"
npm run mcp
```

The server uses stdio JSON-RPC, so diagnostics go to stderr. VS Code MCP registration is in `.vscode/mcp.json`. The specialist allow-lists and approval policy are executable code, not prompt instructions.

The saved R1-R7 mock transcript is [task1/traces/reference-prompts.json](task1/traces/reference-prompts.json). Regenerate it with `npm run traces`; that command deliberately forces deterministic mock mode and uses an injected time of 2026-12-07 08:00 UTC. Data fixtures live in [task1/data](task1/data).

## Task 2: Smart Incident Response

Import [task2/workflows/incident-response.json](task2/workflows/incident-response.json) into n8n. Setup details, spreadsheet headers, sample data, credential binding, and test cases are in [task2/README.md](task2/README.md). The workflow export includes example values in its `Incident Inputs` Set node; edit those fields before each manual test run.

External setup is required to execute the workflow: an n8n instance, an LLM credential, a Google account, and a spreadsheet with the two specified tabs. Credential IDs and spreadsheet selection are intentionally left unconfigured in the export. Sample fictional rows are in [task2/data/team-directory.csv](task2/data/team-directory.csv) and [task2/data/incident-history.csv](task2/data/incident-history.csv).

## Verification

```powershell
npm test
npm run typecheck
npm run lint
npm run format:check
npm run traces
```

Unit/integration tests cover the deterministic hostel rules, MCP stdio client/server, specialist tool isolation, approval pause/resume/reject, request budgets, room isolation, follow-up history, PII masking, incident thresholds, exact output validation, and n8n JSON structure. Import and execute the n8n workflow in your own configured instance to verify node compatibility and live Google Sheets/LLM credentials.

## Submission Notes

- [DESIGN-NOTE.md](DESIGN-NOTE.md) is a draft covering Task 1's architecture and safeguards; personalize it before submitting as your own design explanation.
- [DEMO-RUNBOOK.md](DEMO-RUNBOOK.md) contains the Task 1 R3/R5/limit and Task 2 demonstration steps.
- Task 2 demo run: import the workflow, configure credentials and sheet tabs, run a payment failure and a catalog/search case, then show validation retry/manual routing.
- Live n8n execution and video recording cannot be validated from this workspace because no n8n instance or credentials were supplied.
