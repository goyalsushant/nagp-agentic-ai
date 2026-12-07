export type AgentName = "orchestrator" | "booking" | "kitchen";

export class RequestLimits {
  private readonly modelCalls = new Map<AgentName, number>();
  private readonly specialistCalls = new Map<"booking" | "kitchen", number>();
  private readonly toolCalls = new Map<string, number>();

  constructor(
    private readonly maxModelCallsPerAgent = 3,
    private readonly maxSpecialistCalls = 1,
    private readonly maxCallsPerTool = 1,
  ) {}

  consumeModelCall(agent: AgentName): void {
    const count = this.modelCalls.get(agent) ?? 0;
    if (count >= this.maxModelCallsPerAgent)
      throw new Error(`Model-call limit reached for ${agent}.`);
    this.modelCalls.set(agent, count + 1);
  }

  consumeSpecialistCall(specialist: "booking" | "kitchen"): void {
    const count = this.specialistCalls.get(specialist) ?? 0;
    if (count >= this.maxSpecialistCalls)
      throw new Error(`Specialist-call limit reached for ${specialist}.`);
    this.specialistCalls.set(specialist, count + 1);
  }

  consumeToolCall(toolName: string): void {
    const count = this.toolCalls.get(toolName) ?? 0;
    if (count >= this.maxCallsPerTool) throw new Error(`Tool-call limit reached for ${toolName}.`);
    this.toolCalls.set(toolName, count + 1);
  }

  hasModelCapacity(agent: AgentName): boolean {
    return (this.modelCalls.get(agent) ?? 0) < this.maxModelCallsPerAgent;
  }
}
