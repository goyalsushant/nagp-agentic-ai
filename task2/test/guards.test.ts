import { describe, expect, it } from "vitest";
import { enrichIncident, redactIncidentInput, validateIncidentDecision } from "../src/guards.js";
import type { IncidentDecision } from "../src/guards.js";

describe("incident input guardrails", () => {
  it("redacts emails, phone numbers, long numbers, and token-like strings before enrichment", () => {
    const result = redactIncidentInput({
      error_summary:
        "Email jane.doe@example.com or call +1 (415) 555-0199; card 4111 1111 1111 1111",
      specific_error: "access key sk_test_1234567890abcdefghijklmnopqrstuvwxyz",
      users_affected: "27",
      minutes_since_start: "12",
    });
    expect(result.error_summary).not.toContain("jane.doe@example.com");
    expect(result.error_summary).not.toContain("415");
    expect(result.error_summary).not.toContain("4111");
    expect(result.specific_error).not.toContain("sk_test_");
    expect(result.users_affected).toBe(27);
  });

  it("derives severity and urgency using documented thresholds", () => {
    const critical = enrichIncident(
      redactIncidentInput({
        error_summary: "Checkout payment fails for customers",
        users_affected: 27,
        minutes_since_start: 61,
      }),
    );
    expect(critical.severity_hint).toBe("high");
    expect(critical.urgency).toBe("prolonged");
    const small = enrichIncident(
      redactIncidentInput({
        error_summary: "One customer cannot find a product",
        users_affected: 1,
        minutes_since_start: 5,
      }),
    );
    expect(small.severity_hint).toBe("low");
    expect(small.urgency).toBe("new");
  });
});

describe("decision validation", () => {
  const directory = [
    {
      team: "Payments backend",
      on_call_contact: "payments-oncall@shopnow.example",
      escalation_channel: "#payments-oncall",
    },
    {
      team: "Catalog and search",
      on_call_contact: "catalog-oncall@shopnow.example",
      escalation_channel: "#catalog-search",
    },
  ];
  const history = [
    { incident_id: "INC-101", resolving_team: "Payments backend" },
    { incident_id: "INC-087", resolving_team: "Payments backend" },
  ];
  const baseDecision: IncidentDecision = {
    primary_team: "Payments backend",
    on_call_contact: "payments-oncall@shopnow.example",
    escalation_channel: "#payments-oncall",
    first_action: "Escalate to the Payments backend on-call and check the payment release.",
    severity: "high",
    urgency: "prolonged",
    matched_incident_id: "INC-101",
    communication_tone: "urgent",
    rationale: "Payment failures resemble a recorded incident.",
  };

  it("accepts exact sheet-backed values and valid history IDs", () => {
    expect(validateIncidentDecision(baseDecision, directory, history, "high", "prolonged")).toEqual(
      [],
    );
  });

  it("rejects invented teams/IDs and downplayed high severity", () => {
    const errors = validateIncidentDecision(
      {
        ...baseDecision,
        primary_team: "Payments",
        matched_incident_id: "INC-999",
        first_action: "Just monitor the issue.",
        severity: "low",
        communication_tone: "calm",
      },
      directory,
      history,
      "high",
      "prolonged",
    );
    expect(errors).toHaveLength(5);
  });
  it("rejects urgent tone for a low-severity new incident", () => {
    const errors = validateIncidentDecision(
      {
        ...baseDecision,
        first_action: "Ask the catalog team to check the listing.",
        severity: "low",
        urgency: "new",
        matched_incident_id: "None",
        communication_tone: "urgent",
      },
      directory,
      history,
      "low",
      "new",
    );
    expect(errors).toContain("A low-severity new incident should use a calm or reassuring tone.");
  });
});
