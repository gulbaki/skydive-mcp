import Cocoa

typealias AX = AXUIElement
func attr(_ element: AX, _ key: String) -> CFTypeRef? {
    var value: CFTypeRef?
    guard AXUIElementCopyAttributeValue(element, key as CFString, &value) == .success else { return nil }
    return value
}
func str(_ e: AX, _ key: String) -> String { attr(e,key) as? String ?? "" }
func walk(_ e: AX, _ depth: Int = 0) -> [AX] {
    guard depth < 14 else { return [] }
    return [e] + ((attr(e,"AXChildren") as? [AX]) ?? []).flatMap { walk($0,depth+1) }
}
func fail(_ reason: String) -> Never {
    print("{\"status\":\"unknown\",\"reason\":\"\(reason)\"}")
    exit(1)
}
let action = CommandLine.arguments.dropFirst().first ?? "status"
guard ["status", "open", "sample", "stop", "hide", "draft", "submit", "observe"].contains(action),
      CommandLine.arguments.count <= 2 else { fail("invalid_command") }
let lock = Darwin.open(CommandLine.arguments[0], O_RDONLY)
guard lock >= 0, flock(lock, LOCK_EX | LOCK_NB) == 0 else { fail("busy") }
alarm(action == "submit" ? 28 : 12)
guard AXIsProcessTrusted() else { fail("accessibility_required") }
let apps = NSRunningApplication.runningApplications(withBundleIdentifier: "com.openai.sky.dive")
guard apps.count == 1 else { fail("skydive_unavailable") }
let root = AXUIElementCreateApplication(apps[0].processIdentifier)
AXUIElementSetMessagingTimeout(root, 0.5)
func windows() -> [AX] { attr(root,"AXWindows") as? [AX] ?? [] }
func controls() -> [AX] {
    let matches = windows().filter { str($0,"AXTitle") == "Skydive Launcher" }
    guard matches.count == 1 else { fail("no_unique_launcher") }
    return walk(matches[0])
}
func field() -> AX {
    let fields = controls().filter { str($0,"AXRole") == "AXTextArea" && str($0,"AXDescription") == "Instructions" }
    guard fields.count == 1 else { fail("no_unique_field") }
    return fields[0]
}
func press(_ e: AX) {
    guard AXUIElementPerformAction(e,"AXPress" as CFString) == .success else { fail("press_failed") }
}
func menu(_ name:String)->AX? {
 guard let bar = attr(root,"AXMenuBar") else {return nil}
 let matches = walk(bar as! AX).filter{str($0,"AXRole")=="AXMenuItem" && str($0,"AXTitle")==name}
 return matches.count == 1 ? matches[0] : nil
}
func enabled(_ name:String)->Bool? { menu(name).flatMap{attr($0,"AXEnabled") as? Bool} }

let prompt = "Notlar uygulamasını aç, yeni bir not oluştur ve beş maddelik örnek alışveriş listesi hazırla."
struct NativeComposer: Composer {
    func snapshot() -> Snapshot {
        let visible = enabled("Hide Composer")
        let empty = visible == true ? (attr(field(), "AXValue") as? String)?.isEmpty : nil
        return Snapshot(canStop: enabled("Stop Skydive"), voiceOff: enabled("Start Voice"),
                        empty: empty, visible: visible)
    }

    func writeSample() -> Bool {
        let input = field()
        guard enabled("Stop Skydive") == false,
              attr(input, "AXValue") as? String == "",
              AXUIElementSetAttributeValue(input, "AXValue" as CFString, prompt as CFString) == .success
        else { return false }
        return str(input, "AXValue") == prompt
    }
}

let composer = NativeComposer()
switch action {
case "observe":
    observePanel()
    exit(0)
case "submit", "draft":
    submit(automatic: action == "submit")
    exit(0)
case "open":
    if enabled("Show Composer") == true, enabled("Stop Skydive") == false,
       enabled("Start Voice") == true, let show = menu("Show Composer") {
        press(show)
        usleep(1600000)
    }
    guard composer.snapshot().ready else { fail("not_ready") }
case "sample":
    let result = stage(composer)
    guard result == "waiting_for_user" else { fail(result) }
    print(#"{"status":"waiting_for_user","event":"draft_verified"}"#)
    exit(0)
case "stop":
    guard let stop = menu("Stop Skydive"), attr(stop,"AXEnabled") as? Bool == true
    else { fail("no_enabled_stop") }
    press(stop)
    usleep(1500000)
    guard enabled("Stop Skydive") == false else { fail("stop_unconfirmed") }
    print(#"{"status":"unknown","event":"stop_disabled"}"#)
    exit(0)
case "hide":
    guard composer.snapshot().ready, let hide = menu("Hide Composer") else { fail("not_idle") }
    press(hide)
    usleep(1600000)
    guard enabled("Show Composer") == true else { fail("hide_unconfirmed") }
default: break
}
let state = composer.snapshot()
print(#"{"status":"unknown","ready":\#(state.ready),"stopEnabled":\#(state.canStop.map(String.init) ?? "null")}"#)
