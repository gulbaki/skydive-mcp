import { spawn } from "node:child_process";
import { mkdir, rmdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const binary = fileURLToPath(new URL("../.build/skydive", import.meta.url));
const lock = new URL("../.build/task-active", import.meta.url);
const automatic = process.env.SKYDIVE_AUTO === "1";
const result = z.object({
  status: z.enum(["unknown", "waiting_for_user"]),
  event: z.string().optional(), reason: z.string().optional(),
  ready: z.boolean().optional(), stopEnabled: z.boolean().nullable().optional()
});
type State = z.infer<typeof result>;
async function bridge(action: string, text = ""): Promise<State> {
  return new Promise(resolve => {
    const child = spawn(binary, [action], {stdio:["pipe","pipe","ignore"], timeout: action === "submit" ? 52000 : ["open","draft"].includes(action) ? 36000 : 14000});
    let stdout = "";
    child.stdout.setEncoding("utf8").on("data", chunk => stdout += chunk);
    child.stdin.on("error", () => {});
    child.on("error", () => resolve({status:"unknown",reason:"bridge_unavailable"}));
    child.on("close", () => {
      try { resolve(result.parse(JSON.parse(stdout))); }
      catch { resolve({status:"unknown",reason:"bridge_interrupted"}); }
    });
    child.stdin.end(text);
  });
}
async function reserved() {
  try { await stat(lock); return true; }
  catch (e) { return (e as NodeJS.ErrnoException).code !== "ENOENT"; }
}
if (process.argv[2] === "--release") {
  if ((await bridge("status")).ready !== true) throw Error("Panel must be idle and empty");
  await rmdir(lock);
  process.exit(0);
}
const server = new McpServer({name:"skydive-local",version:"0.1.0-alpha"});
function reply(state: State, held: boolean) {
  const data = {...state, reserved:held, automatic};
  return {content:[{type:"text" as const,text:JSON.stringify(data)}],
          structuredContent:data, isError:Boolean(state.reason)};
}
for (const [name, action, description] of [
  ["skydive_health_check","status","Read-only panel check. If unavailable after setup, use skydive_start_session to launch Skydive."],
  ["skydive_get_status","status","Read panel readiness only. Task outcome is unknown."],
  ["skydive_start_session","open","Launch Skydive if needed and show its text composer. Voice may start briefly."]
] as const) {
  server.registerTool(name,{description,inputSchema:{}},async () => {
    const held = await reserved();
    if (held && action==="open") return reply({status:"unknown",reason:"reserved"},true);
    return reply(await bridge(action),held);
  });
}
server.registerTool("skydive_submit_task", {
  description:"Open Skydive if needed and stage one authorized request. Voice may start briefly. Default requires human Enter. Never retry uncertain delivery. Manual local release required after review.",
  inputSchema:{prompt:z.string().trim().min(1).max(500).regex(/^[^\p{Cc}\u2028\u2029]+$/u)}
},async ({prompt}) => {
  try { await mkdir(lock,{mode:0o700}); }
  catch { return reply({status:"unknown",reason:"reservation_unavailable"},true); }
  const state = await bridge(automatic ? "submit" : "draft",prompt);
  if (state.reason && ["not_ready","changed","accessibility_required","skydive_unavailable","busy","invalid_input","launch_failed","untrusted_skydive","panel_action_failed","panel_timeout"].includes(state.reason)) {
    await rmdir(lock);
  }
  return reply(state,await reserved());
});
await server.connect(new StdioServerTransport());
