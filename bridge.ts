import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { z } from "zod";

const code = z.string().regex(/^[a-z][a-z0-9_]{0,63}$/);
export const nativeStateSchema = z.object({
  status: z.enum(["unknown", "waiting_for_user"]),
  event: code.optional(), reason: code.optional(),
  ready: z.boolean().optional(), stopEnabled: z.boolean().nullable().optional(),
  mutationPossible: z.boolean().optional()
});
export type NativeState = z.infer<typeof nativeStateSchema>;
export type Action = "status" | "open" | "draft" | "submit" | "stop";
export interface BridgeResult { state: NativeState; safeToRelease: boolean }

const deadlines: Record<Action, number> = {
  status: 14_000, open: 36_000, draft: 36_000, submit: 52_000, stop: 14_000
};

/** One process per operation. A transport timeout never implies a Skydive task stopped. */
export class BridgeRunner {
  private active = new Map<ChildProcessWithoutNullStreams, { stop: () => void; done: Promise<BridgeResult> }>();
  private closing = false;

  constructor(
    private binary: string,
    private env: NodeJS.ProcessEnv,
    private options: { timeouts?: Partial<Record<Action, number>>; killGraceMs?: number; maxOutputBytes?: number } = {}
  ) {}

  async run(action: Action, text = "", signal?: AbortSignal): Promise<BridgeResult> {
    if (this.closing || signal?.aborted) return {
      state: { status: "unknown", reason: "request_cancelled", mutationPossible: false }, safeToRelease: true
    };
    // stderr is intentionally discarded: native diagnostics must never disclose a prompt.
    const child = spawn(this.binary, [action], { env: this.env, stdio: ["pipe", "pipe", "pipe"] });
    child.stderr.resume();
    let stop!: () => void;
    const done = new Promise<BridgeResult>(resolve => {
      let started = false;
      let output = "";
      let bytes = 0;
      let interruption: string | undefined;
      let killTimer: NodeJS.Timeout | undefined;
      const interrupt = (reason: string) => {
        if (interruption) return;
        interruption = reason;
        child.kill("SIGTERM");
        killTimer = setTimeout(() => {
          child.kill("SIGKILL");
          // A descendant must not keep inherited output pipes open indefinitely.
          child.stdin.destroy(); child.stdout.destroy(); child.stderr.destroy();
        }, this.options.killGraceMs ?? 500);
        killTimer.unref();
      };
      stop = () => interrupt("request_cancelled");
      const timer = setTimeout(() => interrupt("bridge_timeout"), this.options.timeouts?.[action] ?? deadlines[action]);
      timer.unref();
      const abort = () => interrupt("request_cancelled");
      signal?.addEventListener("abort", abort, { once: true });
      child.once("spawn", () => {
        started = true;
        if (signal?.aborted || this.closing) interrupt("request_cancelled");
      });
      child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
        bytes += Buffer.byteLength(chunk);
        if (bytes > (this.options.maxOutputBytes ?? 16_384)) {
          output = "";
          interrupt("bridge_output_too_large");
        } else if (!interruption) output += chunk;
      });
      child.stdin.on("error", () => {});
      // spawn errors also emit close; settle once, after all child handles are closed.
      child.once("error", () => { interruption ??= "bridge_unavailable"; });
      child.once("close", (exitCode, exitSignal) => {
        clearTimeout(timer);
        if (killTimer) clearTimeout(killTimer);
        signal?.removeEventListener("abort", abort);
        this.active.delete(child);
        if (interruption || exitSignal) {
          resolve({ state: { status: "unknown", reason: interruption ?? "bridge_interrupted", mutationPossible: started }, safeToRelease: !started });
          return;
        }
        try {
          const state = nativeStateSchema.parse(JSON.parse(output));
          if (exitCode === 0 && !state.reason) {
            resolve({ state, safeToRelease: false });
          } else if (exitCode === 1 && state.status === "unknown" && state.reason) {
            // Only the native helper's explicit pre-mutation failure can release a reservation.
            resolve({ state, safeToRelease: state.mutationPossible === false });
          } else {
            resolve({ state: { status: "unknown", reason: "bridge_failed", mutationPossible: true }, safeToRelease: false });
          }
        } catch {
          resolve({ state: { status: "unknown", reason: "bridge_invalid_response", mutationPossible: true }, safeToRelease: false });
        }
      });
      child.stdin.end(text);
    });
    this.active.set(child, { stop, done });
    return done;
  }

  async close(): Promise<void> {
    this.closing = true;
    const running = [...this.active.values()];
    for (const item of running) item.stop();
    await Promise.all(running.map(item => item.done));
  }
}
