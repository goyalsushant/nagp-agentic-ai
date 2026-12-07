import { ChatOpenAI } from "@langchain/openai";
import * as z from "zod/v4";
import type { AgentName, RequestLimits } from "../limits.js";

export function hasConfiguredModel(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}

export async function invokeStructured<TSchema extends z.ZodType>(
  schema: TSchema,
  systemPrompt: string,
  userPrompt: string,
  agent: AgentName,
  limits: RequestLimits,
): Promise<z.infer<TSchema>> {
  limits.consumeModelCall(agent);
  const model = new ChatOpenAI({
    model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
    apiKey: process.env.OPENAI_API_KEY,
    maxRetries: 0,
    timeout: 20_000,
    temperature: 0,
  });
  const structured = model.withStructuredOutput(schema, { name: `${agent}_decision` });
  const output = await structured.invoke([
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ]);
  return schema.parse(output);
}
