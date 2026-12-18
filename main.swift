import Cocoa

typealias AX = AXUIElement
var mutationPossible = false
// Launch and panel transitions can temporarily stall the AX server. Keep
// the longer read budget local to startup, never the typing/Return path.
var startupReadDeadline: TimeInterval = 0
func emit(_ object: [String: Any]) {
    guard var data = try? JSONSerialization.data(withJSONObject: object, options: [.sortedKeys]) else { exit(2) }
    data.append(0x0a)
    FileHandle.standardOutput.write(data)
}
func fail(_ reason: String) -> Never {
    emit(["status": "unknown", "reason": reason, "mutationPossible": mutationPossible])
    exit(1)
}
func attr(_ element: AX, _ key: String) -> CFTypeRef? {
    var value: CFTypeRef?
    let result = readAXAttribute({
        value = nil
        return AXUIElementCopyAttributeValue(element, key as CFString, &value)
    }, pause: { pauseUI(startupReadDeadline > 0 ? 0.45 : 0.12) }, startupPending: {
        ProcessInfo.processInfo.systemUptime < startupReadDeadline
    })
    switch result {
    case .success: return value
    case .attributeUnsupported, .noValue: return nil
    case .cannotComplete: fail("ax_read_timeout")
    case .invalidUIElement: fail("ax_element_changed")
    default: fail("ax_read_failed")
    }
}
func str(_ e: AX, _ key: String) -> String { attr(e,key) as? String ?? "" }
func asAX(_ value: CFTypeRef?) -> AX? {
    guard let value, CFGetTypeID(value) == AXUIElementGetTypeID() else { return nil }
    return unsafeBitCast(value, to: AX.self)
}
func axList(_ value: CFTypeRef?) -> [AX] {
    guard let value else { return [] }
    guard let values = value as? [CFTypeRef], values.count <= 1024 else { fail("ax_tree_limit") }
    let elements = values.compactMap { asAX($0) }
    guard elements.count == values.count else { fail("ax_type_mismatch") }
    return elements
}
func walk(_ element: AX) -> [AX] {
    var pending: [(AX, Int)] = [(element, 0)]
    var result: [AX] = []
    while let (current, depth) = pending.popLast() {
        guard result.count < 1024 else { fail("ax_tree_limit") }
        result.append(current)
        let children = axList(attr(current, "AXChildren"))
        // An incomplete walk cannot prove that an input/control is unique.
        guard children.isEmpty || depth < 24,
              result.count + pending.count + children.count <= 1024 else { fail("ax_tree_limit") }
        pending.append(contentsOf: children.reversed().map { ($0, depth + 1) })
    }
    return result
}
let action = CommandLine.arguments.dropFirst().first ?? "status"
guard ["status", "open", "sample", "stop", "hide", "draft", "submit", "observe"].contains(action),
      CommandLine.arguments.count <= 2 else { fail("invalid_command") }
let mayStart = ["open", "draft", "submit"].contains(action)
alarm(mayStart ? (action == "submit" ? 50 : 34) : 12)
let submittedPrompt = ["draft", "submit"].contains(action) ? readPrompt() : nil
// Check permission before touching the state directory so a sandboxed caller
// sees the missing AX permission even if it also lacks lock-file access.
guard AXIsProcessTrusted() else { fail("accessibility_required") }
let lock = acquireBridgeLock()
let running = NSRunningApplication.runningApplications(withBundleIdentifier: skydiveID)
let launchedHere = running.isEmpty && mayStart
let apps = launchedHere ? [launchSkydive()] : running
guard apps.count == 1 else { fail("skydive_unavailable") }
guard trustedApplication(apps[0]) else { fail("untrusted_skydive") }
let targetLaunchDate = apps[0].launchDate
let targetExecutable = apps[0].executableURL?.resolvingSymlinksInPath()
func ensureTarget() {
    guard !apps[0].isTerminated,
          let current = NSRunningApplication(processIdentifier: apps[0].processIdentifier),
          current.launchDate == targetLaunchDate,
          current.executableURL?.resolvingSymlinksInPath() == targetExecutable,
          trustedApplication(current) else { fail("target_changed") }
}
guard AXUIElementSetMessagingTimeout(AXUIElementCreateSystemWide(), 0.5) == .success
else { fail("ax_timeout_unavailable") }
let root = AXUIElementCreateApplication(apps[0].processIdentifier)
func windows() -> [AX] { axList(attr(root,"AXWindows")) }
func controls() -> [AX] {
    let matches = windows().filter { str($0,"AXTitle") == "Skydive Launcher" }
    guard matches.count == 1 else { fail("no_unique_launcher") }
    return walk(matches[0])
}
func instructionFields() -> [AX] {
    let panels = windows().filter { str($0,"AXTitle") == "Skydive Launcher" }
    guard panels.count == 1 else { return [] }
    return walk(panels[0]).filter { str($0,"AXRole") == "AXTextArea" && str($0,"AXDescription") == "Instructions" }
}
func field() -> AX {
    let fields = instructionFields()
    guard fields.count == 1 else { fail("no_unique_field") }
    return fields[0]
}
func press(_ e: AX) {
    ensureTarget()
    mutationPossible = true
    guard AXUIElementPerformAction(e,"AXPress" as CFString) == .success else { fail("press_failed") }
}
func menu(_ name:String)->AX? {
 guard let bar = asAX(attr(root,"AXMenuBar")) else {return nil}
 let matches = walk(bar).filter{str($0,"AXRole")=="AXMenuItem" && str($0,"AXTitle")==name}
 return matches.count == 1 ? matches[0] : nil
}
func enabled(_ name:String)->Bool? { menu(name).flatMap{attr($0,"AXEnabled") as? Bool} }

let prompt = "Open Notes, create a new note, and write a sample shopping list with five items."
struct NativeComposer: Composer {
    func snapshot() -> Snapshot {
        let visible = enabled("Hide Composer")
        let fields = visible == true ? instructionFields() : []
        guard fields.count <= 1 else { fail("no_unique_field") }
        let empty = fields.first.flatMap { (attr($0, "AXValue") as? String)?.isEmpty }
        return Snapshot(canStop: enabled("Stop Skydive"), voiceOff: enabled("Start Voice"),
                        empty: empty, visible: visible)
    }

    func writeSample() -> Bool {
        ensureTarget()
        let input = field()
        guard enabled("Stop Skydive") == false,
              attr(input, "AXValue") as? String == ""
        else { return false }
        mutationPossible = true
        guard AXUIElementSetAttributeValue(input, "AXValue" as CFString, prompt as CFString) == .success
        else { return false }
        return str(input, "AXValue") == prompt
    }
}

let composer = NativeComposer()
if mayStart { preparePanel(launchedHere: launchedHere) }
switch action {
case "observe":
    observePanel()
    exit(0)
case "submit", "draft":
    guard let submittedPrompt else { fail("invalid_input") }
    submit(submittedPrompt, automatic: action == "submit")
    exit(0)
case "open":
    guard composer.snapshot().ready else { fail("not_ready") }
case "sample":
    let result = stage(composer)
    guard result == "waiting_for_user" else { fail(result) }
    emit(["status": "waiting_for_user", "event": "draft_verified"])
    exit(0)
case "stop":
    guard let stop = menu("Stop Skydive"), attr(stop,"AXEnabled") as? Bool == true
    else { fail("no_enabled_stop") }
    press(stop)
    usleep(1500000)
    guard enabled("Stop Skydive") == false else { fail("stop_unconfirmed") }
    emit(["status": "unknown", "event": "stop_disabled"])
    exit(0)
case "hide":
    guard composer.snapshot().ready, let hide = menu("Hide Composer") else { fail("not_idle") }
    press(hide)
    usleep(1600000)
    guard enabled("Show Composer") == true else { fail("hide_unconfirmed") }
default: break
}
let state = composer.snapshot()
emit(["status": "unknown", "ready": state.ready, "stopEnabled": state.canStop.map { $0 as Any } ?? NSNull()])
