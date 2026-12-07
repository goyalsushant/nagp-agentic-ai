import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const workflow = JSON.parse(
  readFileSync(resolve("task2/workflows/incident-response.json"), "utf8"),
) as {
  nodes: Array<{ name: string; type: string; parameters: Record<string, unknown> }>;
  connections: Record<string, Record<string, Array<Array<{ node: string }>>>>;
};

describe("n8n incident workflow export", () => {
  it("includes the trigger, pre-agent guardrails, AI tools, and validation/retry path", () => {
    const nodeByName = new Map(workflow.nodes.map((node) => [node.name, node]));
    expect(nodeByName.get("Manual Trigger")?.type).toBe("n8n-nodes-base.manualTrigger");
    expect(nodeByName.get("Redact Sensitive Text")?.type).toBe("n8n-nodes-base.code");
    expect(nodeByName.get("Derive Severity and Urgency")?.type).toBe("n8n-nodes-base.code");
    expect(nodeByName.get("Incident Routing Agent")?.type).toBe("@n8n/n8n-nodes-langchain.agent");
    expect(
      workflow.nodes.filter((node) => node.type === "n8n-nodes-base.googleSheetsTool"),
    ).toHaveLength(2);
    expect(nodeByName.has("Validate Tone Alignment")).toBe(true);
    expect(nodeByName.has("Manual Routing Required")).toBe(true);
    expect(workflow.connections["Prepare Retry Feedback"]?.main?.[0]?.[0]?.node).toBe(
      "Prepare Agent Input",
    );
  });

  it("keeps redaction before the model and wires each sheet tool to the agent", () => {
    expect(workflow.connections["Redact Sensitive Text"]?.main?.[0]?.[0]?.node).toBe(
      "Derive Severity and Urgency",
    );
    expect(workflow.connections["Team Directory Tool"]?.ai_tool?.[0]?.[0]?.node).toBe(
      "Incident Routing Agent",
    );
    expect(workflow.connections["Incident History Tool"]?.ai_tool?.[0]?.[0]?.node).toBe(
      "Incident Routing Agent",
    );
  });

  it("contains syntactically valid JavaScript in every Code node", () => {
    for (const node of workflow.nodes.filter(
      (candidate) => candidate.type === "n8n-nodes-base.code",
    )) {
      expect(() => new Function(String(node.parameters.jsCode)), node.name).not.toThrow();
    }
  });
  it("ensures the new n8n tone validator is connected before the retry decision", () => {
    expect(workflow.connections["Validate Agent Output"]?.main?.[0]?.[0]?.node).toBe(
      "Validate Tone Alignment",
    );
    expect(workflow.connections["Validate Tone Alignment"]?.main?.[0]?.[0]?.node).toBe(
      "Decision Valid?",
    );
  });
});
