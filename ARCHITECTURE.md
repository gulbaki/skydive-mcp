# Architecture

**English** · [Türkçe](ARCHITECTURE_TR.md)

The MCP client talks to `server.ts` over stdio. The server uses the official MCP
SDK and Zod, then calls the Swift bridge at `.build/skydive` to interact with
the macOS Accessibility API (AX).

## How a request reaches Skydive

1. `main.swift` locates the running Skydive process and looks for a single
   **Instructions** field in **Skydive Launcher**. The bridge stops if it
   cannot match the expected English controls.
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

Creating the `.build/task-active` directory atomically prevents simultaneous
submissions from clients sharing an installation. Because delivery can be
uncertain, the reservation survives a server restart. The server automatically
releases it only for specific errors known to occur before writing. Otherwise,
verify the outcome and run `node dist/server.js --release` locally.

The standalone `observe` command holds the CLI lock for six seconds and prints
the names of AXObserver notifications. It provides diagnostics only. It cannot
track task progress.

## Tests

- `npm test` covers 81 state combinations, duplicate writes, uncertain write
  outcomes, and invalid CLI commands.
- `Tests/server.test.mjs` exercises stdio with real SDK clients and a mock
  bridge. It checks invalid inputs, manual mode, and concurrent calls.
- `Tests/smoke.mjs` performs a read-only health check against the real bridge.

For a live check, choose an app that is closed, send one request, and verify
that the app opens. Avoid automatic retries if delivery is uncertain.
See the [validation report](VALIDATION.md) for the live results.
