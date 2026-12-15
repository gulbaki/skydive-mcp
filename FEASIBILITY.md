# Skydive feasibility study · December 15, 2026

**English** · [Türkçe](FEASIBILITY_TR.md)

This log follows the project from its first desktop checks through the
Swift prototype. See the [MCP validation report](VALIDATION.md) for the
later end-to-end tests.

## Environment and integration options

The test Mac ran macOS 27.2.1 (26B131) on Apple Silicon arm64 with Swift 5.10
(SDK 14.4) and Node.js 26.5.0. Both ChatGPT 26.1212.32238 and ChatGPT Classic
1.2026.160 were installed. NSWorkspace detected ChatGPT, `com.openai.sky.dive`,
and its helper process. The Session menu included **Stop Skydive** and
**Stop Skydive and Hide Composer**. A live task was still needed to verify
account access.

The [OpenAI announcement](https://openai.com/index/meet-skydive/),
[guide](https://learn.chatgpt.com/docs/features/skydive), and
[Help Center article](https://help.openai.com/en/articles/20001745-using-skydive-on-your-mac)
describe the user interface. The review found no documented API, CLI, or URL
route for submitting tasks. No `skydive` executable was on PATH. ChatGPT
registered the `codex` URL scheme. Classic registered `chatgpt`, `openai`,
and `com.openai.chat`. These registrations do not establish Skydive support.

ChatGPT reported `NSAppleScriptEnabled=false`. AppleScript and JavaScript for
Automation (JXA) can use System Events, but that approach may require additional
Automation permission and relies on the same accessibility tree. The prototype
uses Swift and AXUIElement to verify the target process and controls and stop
when the expected interface changes.

## Permissions and shortcuts

Initially, `AXIsProcessTrusted` returned false both inside and outside the
sandbox. System Settings later showed device control enabled for ChatGPT and
Skydive. In the final unsandboxed Swift check, both `AXIsProcessTrusted` and
`CGPreflightPostEventAccess` returned true. Screen recording is a separate
Skydive permission. Its switch was not independently checked. Typed requests
do not require microphone access.

Control-Space is configurable. Command-D switches input modes. Minimizing the
panel does not establish cancellation. Pressing Esc twice within one second ends
the session. Skydive can consume ChatGPT and Codex usage allowances.

## Round 1 · Assisted submission

The initial plan was to defer MCP tools until a real Notes task and the
required controls had been tested. Outcomes without reliable evidence would
remain `unknown`.

1. Notes was closed. The **Instructions** field in **Skydive Launcher** was
   empty. The prototype wrote a Turkish request via `AXValue` and verified
   an exact match.
2. A Return event targeting the Skydive process left the draft in place.
   The user reported pressing Enter. Notes then opened. A read-only check
   found a shopping list heading and five distinct items in the active
   editor. The test code never wrote to Notes. Submission required user input.
3. In a separate text-only test, a process-targeted Return also left the
   draft in place. `AXConfirm` returned -25206. Cleanup verified the exact
   draft before removing it. A caret was visible while `AXFocused` was false,
   so sending a global Return could have affected another app. Stop could
   become enabled during editing, making it unsuitable as proof of acceptance
   or completion.
4. The CLI sequence `status` → `hide` → `open` reported readiness as true,
   false, then true. Calling `stop` while idle returned `no_enabled_stop`.
   Active cancellation was still untested.

The fully automatic prototype did not pass this round. Further tests used
one harmless request at a time to look for a reliable submission action and
independent evidence of acceptance. The note creation task was not repeated.

## Round 2 · Automatic submission in the Swift prototype

Automatic submission worked in some trials. Focus and editor state affected
reliability.

| Experiment | Observation |
|---|---|
| Empty and populated accessibility trees | Skydive Launcher contained an `AXTextArea` with `AXDescription` set to Instructions, an empty `AXIdentifier`, and actions `AXShowMenu` and `AXPress`. The Stop Skydive and Speak to Skydive buttons exposed `AXPress` and had empty identifiers. No Send button appeared. |
| Accessibility actions | No Send button was available for `AXPress`. On the text field, both `AXPress` and `AXConfirm` returned -25206. |
| First responder | For a 58-unit UTF-16 draft, `AXSelectedTextRange` was (58, 0) while `AXFocused` was false. App and system focus were unavailable. Activation returned true, and raising the window and setting focus returned 0, but focus did not change immediately. Waiting sometimes allowed verification of the field, focused element, and window. System focus sometimes remained nil. Cocoa’s first responder was not read directly. |
| CGEvent | The test sent key-down and key-up events 65 ms apart to the target process. Without focus, Return (36) and keypad Enter (76) left the draft unchanged. With focus, plain Return and keypad Enter with U+0003 cleared the field in separate trials. Clearing alone did not prove delivery. Return with U+000D produced independently observed app launches. |
| AppleScript | Automated review blocked the first attempt because a task might still be active. Idle checks were added. The first permitted run produced no recorded output. In a later test, System Events reported `posted` for key code 36 after confirming the foreground process. The Dictionary draft remained. Delivery was unverified. The server does not use AppleScript. |
| AXValue and keyboard input | After a successful readback, typing a space replaced the entire draft in one trial and appended a space in another. Reading the value alone could not establish the editor’s internal state. Process-targeted Unicode input reproduced a 68-unit test string without using the clipboard. |
| Mouse | The populated panel showed a microphone but no Send icon. In the second round, clicking the field after an accessibility hit test moved the caret to position 2 while `AXFocused` stayed false. No reliable click target for submission was found. |
| AXObserver | Registration returned 0 for `AXValueChanged`, `AXWindowCreated`, `AXFocusedUIElementChanged`, `AXUIElementDestroyed`, `AXAnnouncementRequested`, and `AXLayoutChanged`. All except the announcement event were observed. Editing and window changes also generated notifications. |

### Independent verification and cancellation

The Swift experiment sent requests only to Skydive. No other command launched
the target apps. NSWorkspace confirmed that Calculator, Chess, and Dictionary
started in that order from a closed state. The first two opened directly.
After focus loss and unsuccessful Return and AppleScript attempts, the third
request was entered again in the focused field. Once activity subsided, a
process-targeted Return on the verified draft opened Dictionary. These three
results required multiple attempts and predated the final MCP build.

For a request to wait 20 seconds, the draft cleared and Stop became enabled.
Invoking `AXPress` on **Stop Skydive** disabled Stop and restored the draft.
Cleanup used `AXSelectedText` only after confirming the exact test string.
The experiment could not independently verify cancellation.

In a subsequent Clock test, the field changed during preparation. The
`changed` guard stopped the bridge before writing. The unidentified draft
was left untouched. A real MCP health check returned `ready=false` and
`stopEnabled=false`.

### Interpreting status

| Status | Evidence |
|---|---|
| `waiting_for_user` | The bridge verified a draft and did not send Return. This status does not identify approval prompts inside Skydive. |
| `running` | Stop can become enabled during editing, so this state cannot be inferred reliably. |
| `completed`, `failed`, `cancelled` | No reliable terminal signal was observed. A connection warning alone does not establish failure. |
| `unknown` | Returned after a submission attempt and on independent status checks. |

The input experiments used Apple’s [CGEvent documentation](https://developer.apple.com/documentation/coregraphics/cgevent)
and [UI scripting guide](https://developer.apple.com/library/archive/documentation/LanguagesUtilities/Conceptual/MacAutomationScriptingGuide/AutomatetheUserInterface.html).

## Round 3 · MCP testing

The [alpha validation report](VALIDATION.md) covers subsequent changes, live
MCP tasks, and remaining limitations.
