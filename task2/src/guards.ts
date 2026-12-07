export interface IncidentInput {
  error_summary: string;
  specific_error?: string;
  users_affected: number | string;
  minutes_since_start: number | string;
}

export interface SanitizedIncident extends IncidentInput {
  error_summary: string;
  specific_error: string;
  users_affected: number;
  minutes_since_start: number;
}

export interface EnrichedIncident extends SanitizedIncident {
  severity_hint: "low" | "medium" | "high";
  urgency: "new" | "ongoing" | "prolonged";
}

export interface TeamDirectoryEntry {
  team: string;
  on_call_contact: string;
  escalation_channel: string;
}

export interface IncidentHistoryEntry {
  incident_id: string;
  resolving_team: string;
}

export interface IncidentDecision {
  primary_team: string;
  on_call_contact: string;
  escalation_channel: string;
  first_action: string;
  severity: "low" | "medium" | "high";
  urgency: "new" | "ongoing" | "prolonged";
  matched_incident_id: string;
  communication_tone: "calm" | "reassuring" | "urgent";
  rationale: string;
}

function redactText(value: string): string {
  return value
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[REDACTED_EMAIL]")
    .replace(/\b[A-Z0-9_-]{20,}\b/gi, (candidate) => {
      const looksLikeToken =
        candidate.length >= 32 || (/[A-Z]/i.test(candidate) && /\d/.test(candidate));
      return looksLikeToken ? "[REDACTED_TOKEN]" : candidate;
    })
    .replace(/\+?\d[\d().\s-]{6,}\d/g, (candidate) => {
      return candidate.replace(/\D/g, "").length >= 8 ? "[REDACTED_PHONE_OR_NUMBER]" : candidate;
    })
    .replace(/\b\d{8,}\b/g, "[REDACTED_NUMBER]");
}

export function redactIncidentInput(input: IncidentInput): SanitizedIncident {
  const affected = Number(input.users_affected);
  const minutes = Number(input.minutes_since_start);
  return {
    error_summary: redactText(String(input.error_summary ?? "")),
    specific_error: redactText(String(input.specific_error ?? "")),
    users_affected: Number.isFinite(affected) && affected >= 0 ? affected : 0,
    minutes_since_start: Number.isFinite(minutes) && minutes >= 0 ? minutes : 0,
  };
}

export function enrichIncident(input: SanitizedIncident): EnrichedIncident {
  const symptomText = `${input.error_summary} ${input.specific_error}`;
  const criticalFlow = /payment|checkout|charged twice|duplicate charge/i.test(symptomText);
  const severity: EnrichedIncident["severity_hint"] =
    input.users_affected >= 100 || (criticalFlow && input.users_affected >= 25)
      ? "high"
      : input.users_affected >= 10 || criticalFlow
        ? "medium"
        : "low";
  const urgency: EnrichedIncident["urgency"] =
    input.minutes_since_start < 15
      ? "new"
      : input.minutes_since_start <= 60
        ? "ongoing"
        : "prolonged";
  return { ...input, severity_hint: severity, urgency };
}

export function validateIncidentDecision(
  decision: IncidentDecision,
  directory: TeamDirectoryEntry[],
  history: IncidentHistoryEntry[],
  severityHint: EnrichedIncident["severity_hint"],
  expectedUrgency: EnrichedIncident["urgency"],
): string[] {
  const errors: string[] = [];
  const team = directory.find((entry) => entry.team === decision.primary_team);
  if (!team) {
    errors.push("Primary team must exactly match a Team Directory team name.");
  } else {
    if (decision.on_call_contact !== team.on_call_contact)
      errors.push("On-call contact must exactly match the Team Directory.");
    if (decision.escalation_channel !== team.escalation_channel)
      errors.push("Escalation channel must exactly match the Team Directory.");
  }

  const matchedId = decision.matched_incident_id.trim();
  if (
    matchedId.toLowerCase() !== "none" &&
    !history.some((entry) => entry.incident_id === matchedId)
  ) {
    errors.push("Matched incident ID must be None or an ID in Incident History.");
  }
  if (severityHint === "high") {
    if (decision.severity !== "high") errors.push("High severity cannot be downplayed.");
    if (/just\s+monitor|monitor\s+only|no\s+action/i.test(decision.first_action)) {
      errors.push("A high-severity incident needs an active first action, not monitoring alone.");
    }
  }
  if (decision.urgency !== expectedUrgency)
    errors.push("Urgency must match the value derived from elapsed time.");
  if (
    (severityHint === "high" || expectedUrgency === "prolonged") &&
    decision.communication_tone !== "urgent"
  ) {
    errors.push("High-severity or prolonged incidents need an urgent communication tone.");
  }
  if (
    severityHint === "low" &&
    expectedUrgency === "new" &&
    decision.communication_tone === "urgent"
  ) {
    errors.push("A low-severity new incident should use a calm or reassuring tone.");
  }
  if (!decision.first_action.trim()) errors.push("A clear first action is required.");
  return errors;
}
