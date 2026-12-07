import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { fileURLToPath } from "node:url";
import type { GuestContext } from "../domain/types.js";
import { assertToolAllowed, filterToolsForSpecialist, type Specialist } from "./tool-access.js";

export async function connectSpecialistClient(
  specialist: Specialist,
  context: GuestContext,
  serverEnv: NodeJS.ProcessEnv = {},
): Promise<Client> {
  const client = new Client({ name: `${specialist}-specialist`, version: "1.0.0" });
  const serverPath = fileURLToPath(new URL("./server.ts", import.meta.url));
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--import", "tsx/esm", serverPath],
    env: {
      ...process.env,
      ...serverEnv,
      GUEST_ID: context.guestId,
      GUEST_ROOM: context.room,
    },
  });
  await client.connect(transport);
  return client;
}

export async function listSpecialistTools(client: Client, specialist: Specialist) {
  const { tools } = await client.listTools();
  return filterToolsForSpecialist(specialist, tools);
}

export async function callSpecialistTool(
  client: Client,
  specialist: Specialist,
  name: string,
  args: Record<string, unknown>,
) {
  assertToolAllowed(specialist, name);
  return client.callTool({ name, arguments: args });
}
