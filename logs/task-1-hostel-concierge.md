# Task 1 Decision Log: Hostel Concierge

## Inputs Received

- Assignment describes a fictional Sunrise Hostel and mock-only guest, booking, menu, and kitchen-hour data.
- The logged-in application supplies guest identity and room; guests must not type or override either value.
- One orchestrator is the sole conversational agent and history owner; Booking and Kitchen are specialists with MCP-served tools.
- Booking and Kitchen read actions run without approval. Check-in/checkout requests and orders require explicit human approval.
- The system needs per-agent model-call caps, per-tool/specialist call caps, specialist tool allow-lists, safe error handling, follow-up memory, and faithful action reporting.
- Reference prompts R1-R7 include room 305, a room-204 access attempt, a cross-specialist breakfast request, and an out-of-scope weather request.
- User selected TypeScript and asked to implement both assignment tasks. The workspace began with the assignment PDF and implementation plan only.

## Implementation Decisions

- Use Node.js with strict TypeScript and ESM.
- Use the official MCP TypeScript SDK v2 split packages: `@modelcontextprotocol/server` and `@modelcontextprotocol/client`. The SDK's stdio server/client transports keep the mock service local and easy to inspect.
- Use LangGraph.js checkpointed interrupts for approval pause/resume. Resume on the same thread ID; keep mutations after the interrupt and revalidate mutable state after approval.
- Use Zod schemas at model/tool boundaries and Vitest for domain and integration tests.
- Keep business decisions in deterministic domain functions, independent of the model. The MCP layer will call those functions.
- Use fictional JSON fixtures. Application context is the authority for guest ID and room; a request for another room is rejected before data access.
- Treat action tools as proposal/execute boundaries: proposal is read-only, approval is explicit, and the final reply depends on specialist confirmation.
- Configure the LLM provider through environment variables. No credentials were provided; tests and deterministic behavior must work without them.

## Planned Tool Surface

- Booking: `booking_get_my_booking` (read); `booking_request_action` (approval-gated check-in/checkout).
- Kitchen: `kitchen_get_menu_and_status` (read); `kitchen_request_order` (approval-gated order).
- Booking specialist allow-list contains only the two Booking tools; Kitchen allow-list contains only the two Kitchen tools. Tests will verify both positive and negative discovery/call cases.

## Assumptions and Constraints

- Room 305 is the sample logged-in guest for reference traces; fixture identity values are fictional.
- Check-in is valid only for a booked guest on/after their check-in date. Checkout is valid only for a checked-in guest. A future checkout time is stored as a pending in-memory schedule after approval; booking status remains checked-in until that time and the next booking read applies it.
- Kitchen hours use local hostel time represented by injected time values; tests inject the clock to avoid environment-dependent results.
- The assignment does not specify a model vendor, persistence service, timezone, or n8n version. Model credentials and long-term production storage are not assumed.
- Approval rejection never mutates booking or inventory. Orders are revalidated for open hours and stock at approval time.
- The mock supports simple `today/tomorrow at H am/pm` checkout times in UTC. It has no durable job runner: a due schedule is applied on the next booking read while the MCP server process remains alive.

## Future Enhancements

- Replace in-memory checkpointing, scheduled checkout map, and session store with durable storage and a real scheduler.
- Add timezone-aware business hours and an audit log with correlation IDs.
- Add provider selection, structured-output retry policy, observability, and rate limiting once deployment needs are known.
- Replace fixture repositories with authenticated hostel booking and point-of-sale integrations only after explicit authorization and security review.

## Verification Evidence To Capture

- Unit tests for booking eligibility, room isolation, kitchen hours/stock/allergens, and order totals.
- MCP tests proving specialist allow-list separation.
- Graph tests for approval pause/resume/reject, limits, and truthful reporting.
- R1-R7 traces using the room-305 fixture, including R5 dual delegation and R6 denial.