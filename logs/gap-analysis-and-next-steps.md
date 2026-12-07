# Gap Analysis and Next Steps

Review date: 2026-11-28. Scope: [Task 1 source](../task1), [Task 2 workflow](../task2), [implementation plan](../IMPLEMENTATION-PLAN.md), [Task 1 decision log](task-1-hostel-concierge.md), and [Task 2 decision log](task-2-incident-response.md).

## Review Limitations

- The original assignment PDF could not be read as text during the review. Requirements below come from the implementation plan and decision logs. Verify them against the PDF before submission.
- The review was read-only. Tests, lint, typecheck, and n8n import were **not** run. Checklist results marked done in the plan are earlier claims, not results from this review.

## Current Status

| Area                                               | Status                                                                                           |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Task 1 domain rules, MCP server, specialists        | Implemented; gaps below                                                                          |
| Task 1 approval, limits, memory, R1-R7 traces       | Implemented in mock mode; gaps below                                                             |
| Task 2 workflow export, guards, sample sheet data   | Imports into n8n 2.49.8; logic verified with stubbed Sheets and agent (see Verification Log)       |
| Live n8n run with Google Sheets and LLM credentials | Not done                                                                                         |
| Design note                                         | Draft; needs personalization                                                                     |
| Demo videos                                         | Not recorded                                                                                     |

## Gaps Identified

### Task 1: Hostel Concierge

| #   | Priority | Gap                                                                                                                                                                                                                                                                                                                      | Suggested fix                                                                                                                                                            |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| T1  | High     | `requestedCheckoutTime` in `task1/src/agents/specialists.ts` only parses `today/tomorrow at H am/pm`. Wording such as "check me out at 7 am tomorrow" loses the time, so the proposal becomes an **immediate** checkout.                                                                                                     | Support common time phrasings. If a time is mentioned but cannot be parsed, ask for clarification instead of proposing an immediate checkout. Add regression tests.        |
| T2  | High     | The order approval prompt (`proposal.detail`) omits the allergen notice. The notice is only in the unused `text` field, so the guest approves without seeing allergens. This conflicts with `DEMO-RUNBOOK.md`.                                                                                                                 | Include items, quantities, total, room, and allergens in `detail`. Assert it in `conversation.test.ts`.                                                                   |
| T3  | High     | In `task1/src/graph.ts`, a booking proposal routes straight to approval, so a combined "check me out and order breakfast" request never reaches Kitchen. `compose` also prefers `actionResult` over earlier specialist text, so information can be dropped.                                                                       | Run both specialists before approval. Support one approval per proposal, or one combined approval that lists each action. Compose all results. Test approve/reject paths. |
| T4  | Medium   | Mock `parseOrderItems` always uses quantity 1 ("two coffees" becomes 1). `proposeOrder` checks stock per line, so duplicate lines for one item can exceed stock until commit.                                                                                                                                              | Parse quantities or ask for clarification. Aggregate quantities by `itemId` before stock checks.                                                                          |
| T5  | Medium   | Commit tools in `task1/src/mcp/server.ts` accept an `approved` boolean from the caller. The specialist allow-list is enforced in the client, not the server. A direct MCP client (for example, through `.vscode/mcp.json`) can commit without a human approval step.                                                    | Document the trusted-client boundary. Bind commit authorization to the application, or do not expose commit tools to untrusted clients.                                  |
| T6  | Medium   | Mock-mode routing ignores history, and the R4 follow-up ("And what's on the menu?") contains a keyword. Neither proves context-based follow-ups.                                                                                                                                                                         | Add a truly ambiguous follow-up test (for example, "And the price?") in mock and model mode.                                                                             |
| T7  | Low      | `npm run demo:limits` calls `RequestLimits` directly, not a real concierge turn.                                                                                                                                                                                                                                         | Add an end-to-end demo in which a real turn reaches a limit and the guest sees the message.                                                                              |
| T8  | Low      | `npm run dev` uses the real clock and kitchen hours in UTC. The R3 order demo fails when the kitchen is closed.                                                                                                                                                                                                         | Document `SIMULATED_NOW` in `.env.example` and the runbook, for example `SIMULATED_NOW=2026-11-28T08:00:00.000Z`.                                                         |
| T9  | Low      | Most R1-R7 traces use a fresh session per prompt, so they do not show one continuous conversation.                                                                                                                                                                                                                      | Add a continuous-session trace if the assignment expects one.                                                                                                            |

### Task 2: Smart Incident Response (n8n)

| #   | Priority                     | Gap                                                                                                                                                                                                                                                                                                                    | Suggested fix                                                                                                                                                                                          |
| --- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| N1  | **Closed (verified)**        | Several Code nodes use `mode: runOnceForAllItems` but read `$json`. In n8n 2.49.8, those nodes ran without error with one input item (see verification below).                                                                                                                                                       | No change needed. `$input.first().json` would be clearer if multiple items are ever passed.                                                                                                          |
| N2  | **Fixed**                    | `Read Team Directory` and `Read Incident History` used `operation: "getAll"` and `options.returnAll`. Neither exists in Google Sheets node v4.7, which exposes `read`.                                                                                                                                                  | Changed both nodes to `resource: sheet`, `operation: read`, `authentication: oAuth2`, and empty `options`.                                                                                          |
| N3  | **Fixed (live check pending)** | `Read Incident History` follows `Read Team Directory`, which outputs one item per row. The history read could run once per directory row and duplicate history items.                                                                                                                                                 | Set `executeOnce: true` on `Read Incident History`. Confirm the item count in a live run.                                                                                                             |
| N4  | Medium                       | A valid incident ID is accepted even if the incident is irrelevant. The formatter does not render the resolving team from the history row. Free-text rationale is not checked.                                                                                                                                       | Look up the cited row and render its `resolving_team` and `resolution` from sheet data. Optionally require the primary team to match the resolving team, or flag a mismatch for review.              |
| N5  | Medium                       | Validation does not check the full output schema or enum values (`severity`, `communication_tone`). The "monitor only" check covers only a few phrases.                                                                                                                                                             | Add schema and enum checks. Use the agent's structured output parser if available. Expand downplay phrases or require an action verb plus a team contact.                                             |
| N6  | Medium                       | Task 2 tests cover the TypeScript copy in `task2/src/guards.ts`, not the JavaScript embedded in the workflow. The two copies can drift. The workflow test checks syntax and wiring only.                                                                                                                           | Run each Code node's `jsCode` in tests with stubbed `$input`, `$json`, and `$()` values. Or generate the node code from one shared source.                                                               |
| N7  | **Closed (verified)**        | The retry loop reads `$('Prepare Agent Input').first()` and `$('Derive Severity and Urgency')`. The loop was confirmed in n8n 2.49.8 with a stubbed agent: validation errors reach the retry, the agent ran 3 times (initial plus 2 retries), and `Manual Routing Required` was returned. | Repeat once with the real AI Agent for the demo.                                                                                                                                                       |
| N8  | **Closed (verified)**        | Node versions in the export were checked against n8n 2.49.8. `code` v2, `if` v2.2, `set` v3.4, `googleSheets` v4.7, `agent` v3, and `lmChatOpenAi` v1 are available there. The workflow imports and exports successfully.                                                                                         | Re-export from the live instance after binding credentials, if n8n normalizes parameters.                                                                                                            |
| N9  | Low                          | `Incident Inputs` is a static Set node. Testers must edit it for each run.                                                                                                                                                                                                                                          | Keep it, and save one pinned-data or duplicate-workflow variant per test case for the demo.                                                                                                         |

### Submission

| #   | Gap                                                                                                    | Next step                                                                       |
| --- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| S1  | The assignment PDF was not checked line by line against the deliverables.                               | Build a requirement-to-evidence table from the PDF.                             |
| S2  | `DESIGN-NOTE.md` is a draft.                                                                          | Personalize it and update it after fixes.                                       |
| S3  | Live n8n runs and the plan's open checklist items are incomplete.                                     | Follow the n8n setup and test plan below.                                       |
| S4  | Videos are not recorded: Task 1 R3, R5, and a limit stop; Task 2 demo.                                | Record after fixes and a successful live run.                                   |
| S5  | Traces were generated before these fixes.                                                             | Rerun `npm run traces` and review the output.                                   |

## Recommended Next Steps (in order)

1. **Confirm requirements.** Read the PDF and confirm or adjust the gap list above.
2. **Fix Task 1 high-priority gaps.** Address T1 (checkout time), T2 (allergens in approval), and T3 (combined requests), and add tests.
3. **Fix Task 1 medium/low gaps.** Address T4-T9 as time allows. At minimum, document `SIMULATED_NOW` for demos.
4. ~~Set up n8n locally and import the workflow.~~ Done: n8n 2.49.8 is running in Docker, and the workflow is imported (see Verification Log).
5. **Bind credentials and sheets** in the imported workflow, run it live, then **export it again** to `task2/workflows/incident-response.json`.
6. **Harden validation (N4, N5)** and add Code-node tests (N6).
7. **Run the Task 2 test matrix** (below) and save screenshots or execution logs.
8. **Run local verification:**

   ```powershell
   npm test
   npm run typecheck
   npm run lint
   npm run format:check
   npm run traces
   ```

9. **Finalize docs.** Update `IMPLEMENTATION-PLAN.md` checkboxes, personalize `DESIGN-NOTE.md`, and update `DEMO-RUNBOOK.md` if steps changed.
10. **Record videos** using `DEMO-RUNBOOK.md`.

## Setting Up n8n Locally

Check the [n8n hosting docs](https://docs.n8n.io/hosting/) for current supported Node.js versions and installation options before installing.

### Option A: Docker (recommended)

Requires Docker Desktop on Windows, or Docker Engine in WSL.

```bash
docker volume create n8n_data
docker run -it --rm --name n8n -p 5678:5678 \
  -e GENERIC_TIMEZONE="UTC" -e TZ="UTC" \
  -v n8n_data:/home/node/.n8n \
  docker.n8n.io/n8nio/n8n
```

Open <http://localhost:5678> and create the local owner account. Workflows and credentials persist in the `n8n_data` volume.

### Option B: npm / npx

Requires a Node.js version supported by the n8n release you install.

```bash
npx n8n          # one-off run
# or
npm install -g n8n
n8n start
```

Open <http://localhost:5678>. Data is stored in `~/.n8n`.

### Import the Workflow

1. In n8n, go to **Workflows**, choose **Create workflow**, open the workflow menu, and choose **Import from File**.
2. Select `task2/workflows/incident-response.json`.
3. Open every node and check for warnings, especially Code nodes and Google Sheets nodes (see N1-N3).

### Create the Google Sheet

1. Create a spreadsheet with two tabs named exactly `Team Directory` and `Incident History`.
2. Paste `task2/data/team-directory.csv` into `Team Directory` and `task2/data/incident-history.csv` into `Incident History`. Keep the header row.
3. Add at least one catalog/search incident and one unrelated incident if you need richer history-match tests.

### Google Sheets Credential

Use either method:

**OAuth2 (personal Google account)**

1. In Google Cloud Console, create a project and enable **Google Sheets API** and **Google Drive API**.
2. Configure the OAuth consent screen. Use the External type and add your account as a test user.
3. Create an **OAuth client ID** of type Web application. Add this redirect URI: `http://localhost:5678/rest/oauth2-credential/callback`.
4. In n8n, go to **Credentials**, add **Google Sheets OAuth2 API**, paste the client ID and secret, and click **Sign in with Google**.

**Service account**

1. Create a service account in Google Cloud and download its JSON key.
2. Share the spreadsheet with the service account email as Viewer.
3. In n8n, add a **Google Service Account API** credential with the key. In each Google Sheets node, set authentication to Service Account. The export currently specifies `oAuth2` on the tool nodes.

Then, in `Read Team Directory`, `Read Incident History`, `Team Directory Tool`, and `Incident History Tool`, select the credential, the spreadsheet, and the correct tab.

### LLM Credential

1. In n8n, go to **Credentials** and add **OpenAI API** with your API key.
2. In `OpenAI Chat Model`, select the credential and a tool-calling model.
3. Never commit the key. n8n stores credentials in its own database, and exports contain only credential references.

### Run and Re-export

1. Edit the `Incident Inputs` fields and click **Execute workflow**.
2. Inspect each node's output, especially `Validate Agent Output` and the final `final_response`.
3. After fixes, use **Download** or export and replace `task2/workflows/incident-response.json`. Check that the exported file contains no secrets. Credential IDs and names are references, but remove them if you want an instance-independent export.
4. Run `npm test` again because `task2/test/workflow.test.ts` checks the export structure.

## Task 2 Live Test Matrix

| Case               | Inputs (summary)                                       | Expected                                                                              |
| ------------------ | ------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Payment failure    | Checkout fails at payment; 140 users; 8 min            | Payments backend; high/new; urgent tone; `INC-101`; active first action               |
| Duplicate charge   | Customers charged twice; 30 users; 40 min              | Payments backend; `INC-087`; high/ongoing                                             |
| Catalog/search     | Search returns wrong results; 15 users; 20 min         | Catalog and search; medium/ongoing; `None` unless a matching history row exists        |
| No history match   | Unrelated symptom; 3 users; 5 min                      | Valid team or clarified routing; `matched_incident_id = None`; calm tone              |
| Redaction          | Fictional email, phone, card-like number, token        | Agent input shows `[REDACTED_*]` placeholders only                                     |
| Retry success      | Temporarily tell the agent to use a wrong team once    | First validation fails, the retry passes, and a formatted response is returned         |
| Retry exhaustion   | Force an invalid team every time                       | Exactly two retries, then `Manual Routing Required` output                            |

Record node outputs or screenshots for each case. They provide submission evidence and support the Task 2 demo.

## Verification Log (2026-11-28)

Local instance: Docker image `n8nio/n8n:2.49.8`, container `n8n`, <http://localhost:5678>, volume `n8n_data`.

| Check | Method | Result |
| --- | --- | --- |
| Node types and versions exist | Inspected node definitions inside the container | All versions in the export are available; Google Sheets v4.7 has `read`, not `getAll` |
| Workflow imports | `n8n import:workflow` and `export:workflow` in a disposable container from the same image | 18 nodes imported; Sheets nodes use `read`; `executeOnce` kept |
| Happy path | Disposable container; Sheets reads and AI Agent replaced by Code stubs with the same node names | `Format Front Desk Response` returned Payments backend, high/new, `INC-101` |
| Retry success | Stub returns an invalid team first, then a valid decision | Retry 1 received the validation error; formatted response returned |
| Retry exhaustion | Stub always returns an invalid team | Agent ran 3 times (initial plus 2 retries), then `Manual Routing Required` |
| Redaction in workflow code | Inputs with fictional email, phone, card number, API token, and long number | All five masked before `Prepare Agent Input` |
| Repository tests | `npm ci` and `vitest run` in a temporary Linux copy, because local `node_modules` was installed for Windows | 7 files, 27 tests passed; Prettier check passed for the workflow JSON |
| Import into local instance | `n8n import:workflow` into container `n8n` | Imported as `ShopNow Smart Incident Response`; credentials and sheets are still unbound |

Not yet verified: real Google Sheets reads (including the N3 item count), the real AI Agent with tool calls, and the OpenAI credential.

### Remaining Live Steps in the Running Instance

1. Open <http://localhost:5678> and open **ShopNow Smart Incident Response**.
2. Create Google Sheets and OpenAI credentials (see the setup sections above).
3. In the four Google Sheets nodes, select the credential, spreadsheet, and tab. In `OpenAI Chat Model`, select the OpenAI credential.
4. Run the Task 2 live test matrix.
5. Export the workflow again to `task2/workflows/incident-response.json`. Run `npm test` and `npm run format:check`.

Note: the container uses `TZ=Asia/Kolkata`. This affects only n8n timestamps; workflow logic is not time-zone dependent.
