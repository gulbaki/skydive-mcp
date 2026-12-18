# Skydive Local MCP · v0.2.0-alpha.1

**English** · [Türkçe](README_TR.md)

Skydive Local MCP lets an AI agent draft a request in the Skydive panel on macOS.
It runs locally over stdio and handles one request at a time.

**By default, you review the draft and press Enter in Skydive.** Automatic
submission is experimental. Enable it only for a client you trust.

This independent project relies on Skydive’s English interface.

This version is a hardening candidate for supervised use. Native compilation
and mocked MCP tests do not establish that automatic Enter works in your
installed Skydive version. The earlier live results belong to v0.1.0-alpha.

[Test results](VALIDATION.md) · [Feasibility](FEASIBILITY.md) · [Architecture](ARCHITECTURE.md) · [Security](SECURITY.md)

## One-command setup

Set up Skydive in English, grant the permissions below and install Node.js 22+
with npm. Run one command for your client to use [skydive-mcp on npm](https://www.npmjs.com/package/skydive-mcp).

**Claude Code**
```sh
claude mcp add --scope user skydive -- npx -y skydive-mcp@latest
```

**Codex**
```sh
codex mcp add skydive -- npx -y skydive-mcp@latest
```

Restart your client and request `skydive_health_check`. Claude Desktop has
separate settings. Before replacing an existing entry, finish active work
and resolve any reservation in the old installation. Never run v0.1 alongside v0.2.
Restart to resolve `@latest` again or pin `@0.2.0-alpha.1` for a fixed version.
The bundled universal Swift helper (macOS 14+, arm64 and x86_64) is ad hoc
signed without Apple notarization. If macOS blocks it, build from source.
Skydive itself must support your Mac.

## Installation from source

You’ll need a Mac supported by Skydive, Xcode Command Line Tools, Node.js 22
or newer, npm, and access to Skydive. The build targets the host architecture;
native compilation on Intel does not establish Skydive product support there.
The earlier live environment is recorded in [VALIDATION.md](VALIDATION.md).

[Set up Skydive](https://help.openai.com/en/articles/20001745-using-skydive-on-your-mac)
and open it from ChatGPT. In **System Settings → Privacy & Security**, check
that Skydive can record the screen and control your Mac. The trusted app that
launches the bridge also needs Accessibility or Device Control and Data Access
permission. Typed requests work without microphone access.

Run these commands from the project root.

```sh
npm ci --ignore-scripts
npm test
node Tests/smoke.mjs
```

The smoke test checks the panel over a real MCP connection without sending a
task. An empty, available panel should report `ready=true` and `reserved=false`.
If you see `accessibility_required`, check the permissions of the app running
the command. A health check never launches Skydive. If it reports
`skydive_unavailable`, call `skydive_start_session` after initial setup.
Both session start and task submission can launch Skydive or reveal its hidden
panel. No prompt is submitted by session start.

**Voice can briefly start when Skydive opens.** The bridge tries to switch
a newly launched instance to typing mode. If microphone use is a concern,
disable Skydive microphone access before launch. Existing voice sessions
and drafts block submission. If startup fails, inspect the panel and open
Skydive from ChatGPT. Do not retry an uncertain submission.

To update an existing Git checkout, stop the MCP clients, run
`git pull --ff-only && npm ci --ignore-scripts && npm run build` from the
project root, then restart the clients. Upgrade all installations that control
the same desktop; old servers do not share the new lock. An existing reservation
survives the update. Verify the previous task before releasing it.

## Codex

If you already have a server named `skydive`, check its path with
`codex mcp get skydive`. For a new installation, run the following from
the project root.

```sh
codex mcp add skydive --env SKYDIVE_AUTO=0 -- "$(command -v node)" "$PWD/dist/server.js"
codex mcp get skydive
```

Check the tool list in a new Codex session. If you move the project, update
the registration. To remove it, run `codex mcp remove skydive`.

## Claude Code and other stdio clients

For Claude Code, add this entry to `.mcp.json` in your project root.
Use the output of `command -v node` for the executable and the absolute
path to this repository from `pwd` for the directory containing `dist`.
Other clients such as Hermes can use the same `command`, `args`, and `env` values.

```json
{
  "mcpServers": {
    "skydive": {
      "command": "/opt/homebrew/bin/node",
      "args": ["/ABSOLUTE/SKYDIVEMCP/dist/server.js"],
      "env": {"SKYDIVE_AUTO": "0"}
    }
  }
}
```

## Example session

1. Ask your agent to check the panel with `skydive_health_check`. Use
   `skydive_start_session` to open Skydive or reveal its panel.
2. Ask the agent to bring Clock to the foreground using Skydive. This is the
   `skydive_submit_task` input used in the live test.

   ```json
   {"prompt":"Bring macOS Clock to the foreground. Do nothing else."}
   ```

3. If you see `waiting_for_user`, review the draft. Press Enter in the Skydive
   field only if you want to submit it. If automatic mode reports
   `draft_cleared`, **do not press Enter again**. Check that Clock came to
   the foreground.
4. Use `skydive_get_status` to check the panel. Verify separately that the task
   has finished. Once the panel is empty and Stop is disabled, run
   `node dist/server.js --release <task_id>` locally, using the identifier
   returned by submission. This command does not cancel a task. Use
   `node dist/server.js --reservation` to inspect the current reservation.
5. For a second example, ask the agent to bring only Font Book to the
   foreground using Skydive.

## Tools and recovery

| Tool | Behavior |
|---|---|
| `skydive_health_check` | Reads panel readiness and reservation; does not launch Skydive. |
| `skydive_get_status` | Same observations, including the local task identifier. Does not infer task completion. |
| `skydive_start_session` | Opens or reveals the composer; excluded while another mutation or reservation is active. |
| `skydive_submit_task` | Stages one prompt and returns a local `task_id`; automatic submission remains opt-in. |
| `skydive_stop_task` | Requires the matching `task_id` and `confirm_current_session: true`; requests Stop on the current Skydive session. |

The task identifier belongs to this bridge. Skydive does not expose a native
task identifier through this UI adapter. Stop can affect the currently active
session: check the panel before confirming. `stop_disabled` is an observation,
not proof of cancellation. The reservation remains held after Stop.

Reservations now live in `~/Library/Application Support/skydive-mcp`, shared
across installations for the same macOS user. They survive process restarts
and rebuilding `.build`. Prompts are never written into reservation metadata.
`SKYDIVE_STATE_DIR` can select an absolute private directory for isolated tests;
all clients controlling the same Skydive session must use the same directory.

If an old `.build/task-active` exists, inspect the previous task and run
`node dist/server.js --release-legacy` only after the panel is empty and idle.
The command checks the panel and does not discard a current global reservation.
After a server crash, a stale operation gate can require
`node dist/server.js --recover-operation`; recovery requires the recorded
owner process to be dead and the panel idle, and keeps the task reservation.
`--release-corrupt` can remove a safe reservation with missing/invalid metadata
after the same native idle check; it refuses valid metadata or unknown files.
Missing/corrupt operation ownership or an abandoned recovery marker remains
blocked for manual investigation with all clients stopped.

## Development verification

`npm run test:server` builds and tests the MCP layer using a mock bridge on
Linux or macOS. `npm test` also builds Swift and runs its policy tests on macOS.
GitHub Actions defines both checks, including arm64 and Intel native builds.
These tests do not start Skydive or send a desktop task.

For an explicitly requested one-shot live test, close or move Clock out of
the foreground and run `npm run test:live -- --confirm 0` on the Mac. The
test sends a real request, checks the target app independently, and releases
only its matching reservation after three idle observations. An uncertain
result stops the test without a retry. See [v0.2 validation](VALIDATION_V0_2.md)
for the remaining release gates.

## Known limitations

- Each request must fit on one line and contain at most 500 UTF-16 code units.
- Automatic submission requires `SKYDIVE_AUTO=1` in the server environment.
  If the bridge cannot verify focus or panel readiness, you may need to
  intervene. Switching apps can leave a partial draft. Review it before sending.
- `status=unknown` means the outcome is uncertain. Panel readiness, the Stop
  button, and `draft_cleared` cannot establish completion or cancellation.
  Do not resubmit a request when delivery is uncertain.
- The reservation covers clients sharing the same user state directory. A timeout
  does not stop Skydive. Use Stop or press Esc twice within one second.
  See the [Skydive guide](https://learn.chatgpt.com/docs/features/skydive).
- Stop is available, but native task completion, feedback, and ending a session
  are not exposed by this adapter.
  You handle approvals. Skydive may process screen content and consume
  your usage allowance.
- The Claude Code and Hermes configurations have not been tested in those
  clients. `Tests/live.mjs` sends real tasks and requires `--confirm` plus at
  least one explicit app index.

## License

This project is available under the [MIT License](LICENSE).
