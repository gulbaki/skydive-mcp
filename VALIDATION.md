# v0.1.0-alpha · Live testing on macOS

**English** · [Türkçe](VALIDATION_TR.md)

**All ten target apps reached the foreground across development builds.**
The final uninterrupted run ended after four verified results. Ten consecutive
successes remain unverified. This alpha is suitable for supervised local testing.

## Environment and method

Tests ran on December 15, 2026, on macOS 27.2.1 arm64 with ChatGPT 26.1212.32238.
Codex registered the server globally as `skydive` over stdio with
`SKYDIVE_AUTO=0`. The tools did not load dynamically into the existing chat.
The test client used the official MCP SDK to call `skydive_health_check`,
`skydive_submit_task`, and `skydive_get_status` through the same
`dist/server.js` with `SKYDIVE_AUTO=1`. All requests went through MCP.

`Tests/live.mjs` asks Skydive to bring a specific system app to the foreground.
`Tests/foreground.js` independently checks the target’s full system path and
foreground status through NSWorkspace. It records no unrelated app names or
window contents. The first observed result is either a new process or an
already running app moving to the foreground.

## Results across development builds

Each row shows the first verified outcome for that app. Times are seconds
from the start of `skydive_submit_task`. The Stop interval starts when the
test first observes Stop enabled after the submission call returns and ends
when it first sees the panel ready. The final column records the third
consecutive ready observation. No session ID was available. These measurements
cannot establish actual service runtime or billable usage.

| App | First result | First foreground | Stop interval | Third ready check |
|---|---:|---:|---:|---:|
| Clock | 14.01 | 15.03 | 4.49–20.78 | 22.48 |
| Font Book | 15.87 | 17.69 | 7.90–19.65 | 21.39 |
| Grapher | 15.39 | 16.36 | 9.54–19.90 | 21.63 |
| ColorSync Utility | 16.80 | 17.67 | 10.10–20.82 | 22.53 |
| Digital Color Meter | 15.40 | 16.32 | 9.48–20.97 | 22.75 |
| Audio MIDI Setup | 15.81 | 15.81 | 10.01–20.79 | 22.53 |
| Activity Monitor | 17.03 | 17.91 | 10.52–21.12 | 22.86 |
| Calculator | 17.35 | 17.35 | 9.34–ready not observed | >45 |
| Chess | 7.72 | 7.72 | 3.38–8.63 | 10.54 |
| Dictionary | 15.01 | 15.01 | 8.57–ready not observed | >45 |

### Failures and recovery

- **Font Book** initially returned `delivery_uncertain` after 3.70 seconds.
  The draft remained unchanged and the app stayed closed. Switching to
  keyboard input yielded `waiting_for_user` after 1.74 seconds. The request
  succeeded after the bridge waited for Stop to become inactive and checked
  the typed text.
- **Calculator and Dictionary** reached the foreground. Even with Stop disabled,
  the panel did not meet all readiness criteria within 45 seconds. The cause
  remains unclear. The lock stayed in place until the panel was ready.
- **Chess** initially returned `focus_unconfirmed` after 1.36 seconds. Waiting
  for focus instead of sleeping for a fixed interval resolved that case.
  The same guard triggered after 2.81 seconds on a later Clock attempt.
- There were no uncontrolled retries. Cleanup removed only exact matches for
  test drafts while Stop was disabled. User content was left intact.

## Cancellation test

The MCP request asked Skydive to wait 25 seconds and then bring Tips to the
foreground. Tips was initially closed. At 3.21 seconds the bridge reported
`draft_cleared`. At 3.52 seconds, with the field empty, the reservation held,
and Stop enabled, the test invoked `AXPress` on the visible **Stop Skydive**
button. The action returned code 0.

Stop was disabled and Tips remained closed across 12 checks from 6.33 to
36.58 seconds. The restored draft was removed after an exact match.
These observations are consistent with cancellation. They cannot establish
whether the task began waiting or reached a terminal state. There is no
MCP cancellation tool.

## Final uninterrupted run

The run ended early at the user’s request after four verified outcomes.
Both columns show seconds since submission began.

| App | Foreground | First ready check |
|---|---:|---:|
| Clock | 14.56 | 15.82 |
| Font Book | 16.57 | 18.48 |
| Grapher | 14.00 | 15.85 |
| ColorSync Utility | 16.12 | 77.88 |

The final check returned `ready=true`, `reserved=false`, and `automatic=false`.
The production npm audit reported no known vulnerabilities. The source scan
found no matches for personal paths, email addresses, or common secret key patterns.

## Launching Skydive from MCP · December 16, 2026

A read-only health check confirmed Skydive was closed. An early session start
timed out before the input appeared. With a bounded wait and one panel refresh,
`skydive_start_session` returned ready. An immediate relaunch after quitting
returned `launch_failed` before typing. In a separate test with Skydive and
Clock closed, `skydive_submit_task` in automatic mode cleared the draft at
19.62 s. NSWorkspace saw Clock open at 30.01 s and in front at 31.00 s.
The panel was ready at 33.96 s. The test used an SDK client, not Claude.
