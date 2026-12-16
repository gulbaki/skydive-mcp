# Security boundaries

**English** · [Türkçe](SECURITY_TR.md)

## Data handling

The server communicates only over stdio. It keeps prompts out of command-line
arguments, persistent logs, and error messages. The bridge does not use the
clipboard, screenshots, private APIs, session credentials, or app databases.

Skydive itself may process screen content and consume your usage allowance.
Close sensitive windows before starting. Check your MCP client’s logging
policy separately.

## User control

By default, you review the draft and submit it yourself. Enable automatic mode
through the local environment only for trusted clients and tasks you have
already authorized. It lets an agent send instructions that can change your
desktop. Keep client approvals enabled. The server does not screen the content
of instructions.

Accessibility reads and keystrokes are separate operations. Focus or text can
change between them. Avoid using the panel while the bridge is typing. Use
**Stop** if you need to take over.

## Locks and timeouts

Swift uses `flock` to prevent concurrent invocations of the same binary.
The timeouts apply to the bridge. A Skydive task can continue after they expire.

| Operation | Swift alarm | Node.js timeout |
|---|---:|---:|
| Default | 12 seconds | 14 seconds |
| Start session or stage a draft | 34 seconds | 36 seconds |
| Automatic submission | 50 seconds | 52 seconds |

The MCP reservation covers only MCP processes sharing an installation.
Direct CLI calls, separate installations, and manual interaction fall outside
that reservation. **Never delete `.build` or run `--release` while a task is active.**

The Stop control cannot identify a task or establish its outcome. Use the
experimental CLI `stop` command only in your own session. It could interrupt
someone else’s work, so the MCP server does not expose it. Do not resubmit
a request if you are unsure whether it was delivered.
