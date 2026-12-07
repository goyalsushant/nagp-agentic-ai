# Project Instructions

- Keep booking and kitchen rules deterministic and separate from model prompts.
- Use only the official MCP TypeScript SDK packages, `@modelcontextprotocol/server` and `@modelcontextprotocol/client`.
- MCP server stdout is reserved for JSON-RPC; log diagnostics to stderr.
- Read the [MCP TypeScript SDK v2 documentation](https://ts.sdk.modelcontextprotocol.io/v2/) and [MCP specification](https://modelcontextprotocol.io/specification/latest) when changing MCP transport/tool behavior.
- Never accept guest identity or room from model-generated tool arguments or free-form guest messages.
- Keep approval enforcement and specialist tool allow-lists in executable code; prompts are not authorization controls.
- Use fictional data only and never commit credentials.