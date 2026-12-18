#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { BridgeRunner, nativeStateSchema, type NativeState } from "./bridge.js";
import { StateError, StateStore, phaseSchema, stateDirectory } from "./state.js";

const automatic = process.env.SKYDIVE_AUTO === "1";
const directory = stateDirectory();
const store = new StateStore(directory, fileURLToPath(new URL("../.build/task-active", import.meta.url)));
const runner = new BridgeRunner(fileURLToPath(new URL("../.build/skydive", import.meta.url)), {
  ...process.env, SKYDIVE_STATE_DIR: directory
});
await store.init();

const outputSchema = nativeStateSchema.extend({
  reserved: z.boolean(), automatic: z.boolean(),
  task_id: z.uuid().optional(), created_at: z.iso.datetime().optional(), phase: phaseSchema.optional(),
  reservation_corrupt: z.boolean().optional(), legacy_reserved: z.boolean().optional(), operation_busy: z.boolean().optional()
});

async function data(state: NativeState) {
  let reservation = await store.reservation();
  // A competing writer may be between mkdir and task.json publication
  // (or between unlink and rmdir). Never advise recovery mid-operation.
  const busy = await store.operationBusy();
  if (reservation.corrupt && !busy) reservation = await store.reservation();
  const legacy = await store.legacyReserved();
  return {
    ...state, reserved: reservation.reserved || legacy, automatic,
    ...(reservation.metadata ? {
      task_id: reservation.metadata.task_id, created_at: reservation.metadata.created_at, phase: reservation.metadata.phase
    } : {}),
    ...(reservation.corrupt && !busy ? { reservation_corrupt: true } : {}),
    ...(legacy ? { legacy_reserved: true } : {}),
    operation_busy: busy
  };
}

async function reply(state: NativeState, finishing = false) {
  const observed = await data(state);
  const value = finishing ? { ...observed, operation_busy: false } : observed;
  return { content: [{ type: "text" as const, text: JSON.stringify(value) }], structuredContent: value, isError: Boolean(state.reason) };
}

function failure(error: unknown): NativeState {
  return { status: "unknown", reason: error instanceof StateError ? error.reason : "state_unavailable" };
}

async function verifyIdle(signal?: AbortSignal): Promise<void> {
  const result = await runner.run("status", "", signal);
  if (result.state.reason || result.state.ready !== true) throw new StateError(result.state.reason ?? "panel_not_idle");
}

// Recovery is deliberately local: an agent cannot discard an unresolved reservation.
if (process.argv.length > 2) {
  try {
    const [command, id, ...extra] = process.argv.slice(2);
    if (extra.length) throw new StateError("invalid_command");
    if (command === "--reservation" && !id) {
      console.log(JSON.stringify(await data({ status: "unknown" })));
    } else if (command === "--recover-operation" && !id) {
      await store.recoverOperation(() => verifyIdle());
      console.log(JSON.stringify(await data({ status: "unknown", event: "operation_recovered" })));
    } else if (command === "--release" && id && z.uuid().safeParse(id).success) {
      const released = await store.mutate(async () => {
        await store.requireTask(id);
        await verifyIdle();
        await store.release(id);
        return (await reply({ status: "unknown", event: "reservation_released" }, true)).structuredContent;
      });
      console.log(JSON.stringify(released));
    } else if ((command === "--release-legacy" || command === "--release-corrupt") && !id) {
      const released = await store.mutate(async () => {
        await verifyIdle();
        if (command === "--release-legacy") await store.releaseLegacy();
        else await store.releaseCorrupt();
        return (await reply({ status: "unknown", event: "reservation_released" }, true)).structuredContent;
      });
      console.log(JSON.stringify(released));
    } else throw new StateError(command === "--release" ? "task_id_required" : "invalid_command");
  } catch (error) {
    // CLI stdout is not connected as a protocol transport.
    console.log(JSON.stringify(await data(failure(error))));
    process.exitCode = 1;
  } finally { await runner.close(); }
} else {
  const server = new McpServer({ name: "skydive-local", version: "0.2.0-alpha.1" });
  const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
  const changesDesktop = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true };
  let readingStatus = false;

  for (const [name, description] of [
    ["skydive_health_check", "Read-only panel and local reservation check. Does not launch Skydive. Use start_session if unavailable after setup."],
    ["skydive_get_status", "Read panel readiness and local task_id. A local reservation ID and an idle panel do not prove Skydive task completion."]
  ] as const) {
    server.registerTool(name, { description, inputSchema: {}, outputSchema, annotations: readOnly }, async (_, extra) => {
      if (readingStatus) return reply({ status: "unknown", reason: "status_busy" });
      readingStatus = true;
      try { return await reply((await runner.run("status", "", extra.signal)).state); }
      catch (error) { return reply(failure(error)); }
      finally { readingStatus = false; }
    });
  }

  server.registerTool("skydive_start_session", {
    description: "Launch Skydive if needed and show its text composer. Voice may start briefly. No task is submitted. Blocked while another mutation or unresolved reservation exists.",
    inputSchema: {}, outputSchema, annotations: { ...changesDesktop, destructiveHint: false }
  }, async (_, extra) => {
    try {
      const response = await store.mutate(async () => {
        if (extra.signal.aborted) return reply({ status: "unknown", reason: "request_cancelled" }, true);
        if (await store.legacyReserved()) throw new StateError("legacy_reservation");
        if ((await store.reservation()).reserved) throw new StateError("reserved");
        return reply((await runner.run("open", "", extra.signal)).state, true);
      });
      return response;
    } catch (error) { return reply(failure(error)); }
  });

  server.registerTool("skydive_submit_task", {
    description: "Stage one authorized request in Skydive. Default requires human Enter; automatic mode is local opt-in. Voice may start briefly. Never retry uncertain delivery. Returns a local task_id for inspection, Stop and manual local release; this ID is not a Skydive service task ID.",
    inputSchema: { prompt: z.string().trim().min(1).max(500).regex(/^[^\p{Cc}\u2028\u2029]+$/u)
      .refine(text => Buffer.from(text, "utf8").toString("utf8") === text, "Prompt must contain valid Unicode") },
    outputSchema, annotations: changesDesktop
  }, async ({ prompt }, extra) => {
    try {
      const response = await store.mutate(async () => {
        if (extra.signal.aborted) return reply({ status: "unknown", reason: "request_cancelled" }, true);
        if (await store.legacyReserved()) throw new StateError("legacy_reservation");
        const task = await store.createReservation();
        const outcome = await runner.run(automatic ? "submit" : "draft", prompt, extra.signal);
        if (outcome.safeToRelease && outcome.state.reason) await store.release(task.task_id);
        else await store.phase(task.task_id, outcome.state.status === "waiting_for_user" ? "waiting_for_user" :
          outcome.state.event === "draft_cleared" ? "submitted_unknown" : "delivery_unknown");
        return reply(outcome.state, true);
      });
      return response;
    } catch (error) { return reply(failure(error)); }
  });

  server.registerTool("skydive_stop_task", {
    description: "Request Stop for the currently visible Skydive session, only after the user explicitly confirmed that session is theirs to stop. Requires the matching local task_id. Skydive exposes no service task ID, so this cannot identify or prove cancellation of an individual task. A stop_disabled observation retains the reservation; inspect the task and draft before local release.",
    inputSchema: { task_id: z.uuid(), confirm_current_session: z.literal(true) },
    outputSchema, annotations: changesDesktop
  }, async ({ task_id }, extra) => {
    try {
      const response = await store.mutate(async () => {
        if (await store.legacyReserved()) throw new StateError("legacy_reservation");
        await store.requireTask(task_id);
        const outcome = await runner.run("stop", "", extra.signal);
        if (outcome.state.event === "stop_disabled") await store.phase(task_id, "stop_requested");
        return reply(outcome.state, true);
      });
      return response;
    } catch (error) { return reply(failure(error)); }
  });

  let shutdown: Promise<void> | undefined;
  const close = () => shutdown ??= (async () => {
    await runner.close();
    await server.close();
    process.stdin.pause();
  })();
  process.once("SIGTERM", () => { void close(); });
  process.once("SIGINT", () => { void close(); });
  process.stdin.once("end", () => { void close(); });
  process.stdout.once("error", () => { void close(); });
  server.server.onclose = () => { void close(); };
  await server.connect(new StdioServerTransport(process.stdin, process.stdout, { maxBufferSize: 65_536 }));
}
