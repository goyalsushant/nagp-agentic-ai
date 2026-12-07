# Task 2 Decision Log: Smart Incident Response

## Inputs Received

- Assignment requests an n8n workflow beginning with a Manual Trigger and collecting `error_summary`, optional `specific_error`, `users_affected`, and `minutes_since_start`.
- Sensitive text must be redacted before the agent: emails, phone numbers, and long number/token-like strings.
- Workflow derives `severity_hint` and `urgency`, then routes with an AI Agent using separate Google Sheets tools for Team Directory and Incident History.
- It must cite a real past incident and resolving team on a match, clearly report no match otherwise, and never invent teams, contacts, or incident IDs.
- Output guards check exact team, incident ID, high-severity first action, and severity/tone fit; validation retries are capped at two before manual routing.
- Deliverables include a JSON workflow export and demo video. The assignment's sample team names are Payments backend and Catalog and search.
- No n8n instance, Google credentials, spreadsheet, or LLM credential is present in the workspace.

## Implementation Decisions

- Deliver an importable n8n workflow JSON plus a task-specific README and fictional CSV/sample sheet data.
- Keep redaction and enrichment in Code nodes before any LLM node.
- Treat Google Sheets as the source of truth for the allowed team/contact list and incident IDs; configure two distinct Google Sheets tools with narrow descriptions.
- Use structured agent output internally, followed by deterministic validation against directory/history data. Render a concise natural-language response only after validation.
- Implement retry count in workflow state with a maximum of two retries after the initial response; then produce a manual-routing response.
- Leave credential references unconfigured in the export and document how to bind credentials in the user's n8n instance. Never include API keys or personal data.
- Determine exact n8n node type/version and connection schema during workflow construction; validate by import into an available n8n instance if one becomes available.

## Inputs and Planned Workflow Fields

- Trigger fields: `error_summary`, `specific_error`, `users_affected`, `minutes_since_start`.
- Enrichment fields: `severity_hint` (`low`, `medium`, `high`) and `urgency` (`new`, `ongoing`, `prolonged`).
- Agent decision fields: exact primary team, on-call contact, escalation channel, first action, severity, urgency, matched incident ID (`None` or real ID), and concise rationale.
- Spreadsheet tabs: Team Directory (`team`, `owns`, `typical_symptoms_reported`, `on_call_contact`, `escalation_channel`) and Incident History (`incident_id`, `symptoms_reported`, `resolving_team`, `root_cause`, `resolution`).

## Assumptions and Constraints

- Initial proposed severity thresholds: high for broad impact (for example 100+ customers) or widespread payment/checkout failure; medium for a smaller multi-customer issue; low for limited impact. Symptoms can raise severity even when the reported count is uncertain.
- Initial urgency thresholds: new under 15 minutes; ongoing from 15 through 60 minutes; prolonged beyond 60 minutes.
- These thresholds are implementation choices, not facts from the assignment, and will be documented for the design/demo.
- No exact n8n release, LLM provider, spreadsheet ID, credential names, or deployment target was provided.
- Email/phone/token masking is a best-effort guardrail; it should be tested on representative patterns and must not be presented as a guarantee against every secret format.
- The workflow is a decision aid for front-desk staff, not an automated production incident-management integration.

## Future Enhancements

- Add additional teams/incidents and maintain sheet headers through a versioned schema check.
- Add a human approval/escalation node for severe incidents and notification delivery after contact details are verified.
- Add stronger secret detection, redaction regression tests, and an audit trail that avoids storing raw sensitive text.
- Add confidence thresholds and a human review path for ambiguous symptom-to-team matches.
- Add workflow integration tests against a pinned n8n version and sample Google Sheets fixture.

## Verification Evidence To Capture

- Import/export check in the target n8n version.
- Test payment failure and duplicate-charge history match; test catalog/search routing and a no-match case.
- Test email, phone, and token-like value masking before the agent.
- Test invalid team/contact/incident ID, high-severity downplay, retry success, and retry exhaustion.
- Capture a demo run and confirm workflow exports contain no real credentials or personal data.