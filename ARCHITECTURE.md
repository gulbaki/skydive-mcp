# Architecture

**English** · [Türkçe](ARCHITECTURE_TR.md)

The MCP client talks to `server.ts` over stdio. The server uses the official MCP
SDK and Zod. `state.ts` serializes desktop mutations and owns durable reservation
metadata. `bridge.ts` bounds the lifetime and output of the Swift subprocess
at `.build/skydive`, which interacts with the macOS Accessibility API (AX).

## How a request reaches Skydive

1. The bridge validates a prompt before opening or manipulating an app.
   `Startup.swift` checks the signed identity of both newly launched and
   already running Skydive processes. `main.swift` looks for a single
   **Instructions** field in **Skydive Launcher**. The bridge stops if it
   cannot match the expected English controls or its bounded AX traversal
   cannot establish uniqueness. AX timeouts apply process-wide, including
   descendant controls. Target process identity is rechecked before mutations.
2. `Policy.swift` and the `Composer` protocol support the original `sample`
   command. `Submission.swift` uses the same `NativeComposer` readiness checks.
3. In manual mode, the bridge sets `AXValue` and reads the draft back.
   In experimental automatic mode, it tries to activate the app, raise the
   window with `AXRaise`, and focus the field with `AXFocused`. It sends
   Unicode key events to the Skydive process and checks the resulting text.
4. If Stop is enabled, the bridge waits up to 10 seconds. Before sending
   Return, it rechecks the process, window, focus, and text. It sends both
   key-down and key-up events directly to Skydive’s process ID. No global
   keystrokes are sent.

## Process lifetime and locking

The server starts a Swift process for each call, passes the request via stdin,
and reads the JSON response. It does not write the prompt to disk.

The private state directory defaults to
`~/Library/Application Support/skydive-mcp`. Separate repository installations
for the same user share it. `SKYDIVE_STATE_DIR` supports explicitly isolated
test environments. `LocalState.swift` holds `flock` on `bridge.lock` so that
replacing the native executable cannot remove cross-process exclusion.

The MCP `operation-active` gate serializes open, submit, Stop and local release.
The independent `task-active/task.json` reservation survives process restarts
and records only a random local identifier, creation time and bridge phase.
No prompt is stored. Task phases describe adapter observations, never a service
task result. An explicit native error before any UI mutation or a proven spawn failure can
release a newly created reservation. Cancellation, malformed responses, and
unknown delivery keep it. There is no time-based expiry or automatic resubmission.

Release requires the matching local task ID and an idle/empty native panel
observation while holding the mutation gate. Local legacy/corrupt recovery is
explicit. Operation recovery requires a dead recorded owner and idle panel;
it does not discard the task reservation. See the README for commands.

Each child has a deadline, output limit and bounded termination escalation.
MCP cancellation terminates that request's bridge, while transport shutdown
cleans up active child processes. Neither action proves a Skydive task stopped.
`skydive_stop_task` requests the UI Stop control for the confirmed current
session and leaves the task reservation in place.

The standalone `observe` command holds the CLI lock for six seconds and prints
the names of AXObserver notifications. It provides diagnostics only. It cannot
track task progress.

## Tests

- `npm test` builds Swift and tests policy states, Unicode chunking and input
  validation, plus the MCP suite. It requires macOS for the native build.
- `npm run test:server` exercises real SDK clients against a mock bridge,
  including cross-installation reservations, cancellation and process failures.
- `Tests/smoke.mjs` performs a read-only health check against the real bridge.

For a live check, choose an app that is closed, send one request, and verify
that the app opens. Avoid automatic retries if delivery is uncertain.
See the [earlier validation report](VALIDATION.md) for historical live results
and [v0.2 validation](VALIDATION_V0_2.md) for the current candidate.
