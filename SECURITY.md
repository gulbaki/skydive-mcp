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

Swift uses `flock` on a stable per-user `bridge.lock` file to prevent
concurrent native invocations across installations using the same state directory.
The timeouts apply to the bridge. A Skydive task can continue after they expire.

| Operation | Swift alarm | Node.js timeout |
|---|---:|---:|
| Default | 12 seconds | 14 seconds |
| Start session or stage a draft | 34 seconds | 36 seconds |
| Automatic submission | 50 seconds | 52 seconds |

The MCP reservation covers MCP processes sharing the same private user state
directory. Upgrade and restart every installation; older servers do not use
this shared lock. Direct native CLI calls and manual interaction do not honor
the persistent MCP task reservation. An explicit `SKYDIVE_STATE_DIR` changes
the lock namespace; do not isolate clients controlling the same desktop.
Do not remove state files or release a reservation while a task is active.

The state directory must belong to the current user and deny group/other
access. Symlinked lock files are rejected. Prompts are not persisted. A
reservation does not expire when the server exits. Local release requires
the matching task ID plus an empty, idle panel observation under the operation
gate. Damaged ownership metadata fails closed rather than being guessed.

The Stop control cannot identify a service task or establish its outcome.
`skydive_stop_task` requires the matching local reservation and explicit
confirmation of the current session. It can affect whoever is currently using
that Skydive session. Stop retains the reservation and reports an observation,
not a terminal cancellation result. Do not resubmit uncertain delivery.

Both launched and already running targets must satisfy the expected signed
Skydive identity. These checks guard target selection; they do not make UI
reads and event delivery atomic. The bridge is still an experimental UI
adapter. Signed/notarized distribution and current-version live testing are
separate release gates.
