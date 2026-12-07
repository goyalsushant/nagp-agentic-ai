# Task 2: Smart Incident Response

For a step-by-step explanation of the problem, every workflow node, setup, testing, and the demo, see [TASK2-GUIDE.md](TASK2-GUIDE.md).

For a recording-ready narration and detailed n8n demonstration steps, see [TASK2-VIDEO-SCRIPT.md](TASK2-VIDEO-SCRIPT.md).

## Import and Configure

1. Import `workflows/incident-response.json` into an n8n instance that has the built-in Google Sheets and AI Agent nodes.
2. Create a spreadsheet with two tabs named `Team Directory` and `Incident History`.
3. Use the first row as headers. Copy the fictional rows from `data/team-directory.csv` and `data/incident-history.csv` into their matching tabs.
4. Configure Google Sheets credentials in n8n. In `Read Team Directory`, `Read Incident History`, `Team Directory Tool`, and `Incident History Tool`, select the spreadsheet and the appropriate tab. The export intentionally contains blank document/sheet selectors because credential IDs are instance-specific.
5. Configure the OpenAI Chat Model credential in the workflow. The model is set to `gpt-4o-mini`; select another tool-calling model if required by the account.
6. Edit values in the `Incident Inputs` Set node and click **Execute Workflow**.

## Input and Guardrails

The `Incident Inputs` node provides the Manual Trigger test fields: `error_summary`, `specific_error`, `users_affected`, and `minutes_since_start`. Redaction runs before the agent. It masks email addresses, phone-like numbers, long digit strings, and token-like strings; it is a best-effort pattern guardrail, not a guarantee against every possible secret format.

Severity thresholds in the enrichment Code node:

- High: 100 or more affected customers, or payment/checkout/duplicate-charge symptoms with at least 25 affected.
- Medium: 10 or more affected customers, or a critical payment/checkout symptom below the high threshold.
- Low: otherwise.
- New: under 15 minutes. Ongoing: 15 through 60 minutes. Prolonged: over 60 minutes.

The agent has two distinct Google Sheets tools. Team and contact values are validated against the directory; incident IDs are validated against history or must be `None`. High severity cannot be downplayed to monitoring alone. Urgency must match the derived value; high-severity/prolonged incidents require an urgent tone. Failed output receives at most two retries, after which `Manual Routing Required` returns a human-readable escalation message.

## Test Cases

- Payment failure: use checkout/payment failure affecting many users; expect Payments backend and a forceful first action.
- History match: use duplicate charges; expect a real `INC-087` reference and Payments backend.
- Catalog/search issue: use empty/wrong search results; expect Catalog and search, with a history lookup when symptoms plausibly match.
- No history match: use unrelated symptoms; expect `matched_incident_id` set to `None`, not an invented reference.
- Redaction: include fictional email, phone, card-like digits, and token-like text; verify the agent prompt receives masked versions.
- Validation retry: force an invalid team/contact or incident ID; verify feedback is returned and no more than two retries occur.
- Retry exhaustion: keep the output invalid through both retries; verify the final manual-routing response.

## Runtime Boundary

This repository does not contain Google or LLM credentials and cannot validate a live import. n8n node versions and credential selectors can differ by instance; complete the import/configuration steps above, then save an export from the target instance if it normalizes node settings. Do not commit credentials or real incident data. Record the Task 2 demo video after the configured workflow has been run.
