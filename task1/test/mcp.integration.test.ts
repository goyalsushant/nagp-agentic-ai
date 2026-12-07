import { describe, expect, it } from "vitest";
import {
  callSpecialistTool,
  connectSpecialistClient,
  listSpecialistTools,
} from "../src/mcp/clients.js";

describe("MCP stdio integration", () => {
  it("starts a specialist-scoped server with trusted guest context", async () => {
    const client = await connectSpecialistClient("booking", { guestId: "guest-305", room: "305" });
    try {
      const tools = await listSpecialistTools(client, "booking");
      expect(tools.map((tool) => tool.name)).toEqual([
        "booking_get_my_booking",
        "booking_request_action",
        "booking_commit_action",
      ]);
      const result = await callSpecialistTool(client, "booking", "booking_get_my_booking", {});
      const textBlock = result.content.find((block) => block.type === "text");
      expect(textBlock?.text).toContain('"room":"305"');
      await expect(
        callSpecialistTool(client, "booking", "kitchen_get_menu_and_status", {}),
      ).rejects.toThrow(/cannot access/);
    } finally {
      await client.close();
    }
  });
});
