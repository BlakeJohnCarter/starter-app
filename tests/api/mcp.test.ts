/** The MCP server, through the official client, as different roles. Same RLS as the web app. */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildWorld, functionsUrl, type World } from "./support/actors.ts";

let world: World;
const open: Client[] = [];

beforeAll(async () => {
  world = await buildWorld();
});
afterAll(async () => {
  await Promise.all(open.map((c) => c.close()));
});

async function connect(token: string) {
  const client = new Client({ name: "api-test", version: "0" });
  const transport = new StreamableHTTPClientTransport(new URL(functionsUrl("mcp")), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  await client.connect(transport);
  open.push(client);
  return client;
}

const text = (r: Awaited<ReturnType<Client["callTool"]>>) => (r.content as { text: string }[])[0]!.text;

describe("MCP server", () => {
  it("rejects a request without a token (401 + WWW-Authenticate)", async () => {
    const res = await fetch(functionsUrl("mcp"), { method: "POST" });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toMatch(/Bearer/);
  });

  it("lists the expected tools", async () => {
    const client = await connect(world.tokens.viewer);
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["create_note", "get_note", "list_notes", "list_workspaces", "search_notes"]);
  });

  it("editor can create a note and find it", async () => {
    const client = await connect(world.tokens.editor);
    const created = await client.callTool({ name: "create_note", arguments: { workspaceId: world.workspaceId, title: "From MCP zebra" } });
    expect(created.isError).toBeFalsy();
    const found = await client.callTool({ name: "search_notes", arguments: { workspaceId: world.workspaceId, query: "zebra" } });
    expect(text(found)).toContain("From MCP zebra");
  });

  it("viewer cannot create a note", async () => {
    const client = await connect(world.tokens.viewer);
    const res = await client.callTool({ name: "create_note", arguments: { workspaceId: world.workspaceId, title: "Nope" } });
    expect(res.isError).toBe(true);
  });

  it("outsider sees no workspaces", async () => {
    const client = await connect(world.tokens.outsider);
    const res = await client.callTool({ name: "list_workspaces", arguments: {} });
    expect(JSON.parse(text(res))).toEqual([]);
  });
});

describe("MCP hardening", () => {
  it("every response carries a request id, even a 401", async () => {
    const res = await fetch(functionsUrl("mcp"), { method: "POST" });
    expect(res.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("create_note uses the same rules as the UI form: a blank title is refused", async () => {
    const client = await connect(world.tokens.editor);
    const res = await client.callTool({ name: "create_note", arguments: { workspaceId: world.workspaceId, title: "   " } });
    expect(res.isError).toBe(true);
  });
});
