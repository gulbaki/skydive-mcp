# Skydive Local MCP · v0.1.0-alpha

**English** · [Türkçe](README_TR.md)

Skydive Local MCP lets an AI agent draft a request in the Skydive panel on macOS.
It runs locally over stdio and handles one request at a time.

**By default, you review the draft and press Enter in Skydive.** Automatic
submission is experimental. Enable it only for a client you trust.

This independent project relies on Skydive’s English interface.

[Test results](VALIDATION.md) · [Feasibility](FEASIBILITY.md) · [Architecture](ARCHITECTURE.md) · [Security](SECURITY.md)

## Installation

You’ll need an Apple Silicon Mac, Xcode Command Line Tools, Node.js, npm,
and access to Skydive. The project was tested on macOS 27.2.1 with Swift 5.10
and Node.js 26.5.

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

To update an existing Git checkout, run `git pull --ff-only && npm run build`
from the project root, then restart your MCP client. An existing reservation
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
   `node dist/server.js --release` locally to release the lock. This command
   does not cancel a task.
5. For a second example, ask the agent to bring only Font Book to the
   foreground using Skydive.

## Known limitations

- Each request must fit on one line and contain at most 500 UTF-16 code units.
- Automatic submission requires `SKYDIVE_AUTO=1` in the server environment.
  If the bridge cannot verify focus or panel readiness, you may need to
  intervene. Switching apps can leave a partial draft. Review it before sending.
- `status=unknown` means the outcome is uncertain. Panel readiness, the Stop
  button, and `draft_cleared` cannot establish completion or cancellation.
  Do not resubmit a request when delivery is uncertain.
- The lock covers clients sharing the same installation directory. A timeout
  does not stop Skydive. Use Stop or press Esc twice within one second.
  See the [Skydive guide](https://learn.chatgpt.com/docs/features/skydive).
- There are no MCP tools for cancellation, feedback, or ending a session.
  You handle approvals. Skydive may process screen content and consume
  your usage allowance.
- The Claude Code and Hermes configurations have not been tested in those
  clients. `Tests/live.mjs` sends real tasks. Use it only in a controlled test.

## License

This project is available under the [MIT License](LICENSE).
