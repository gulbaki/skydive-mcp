import Cocoa
import Security

let skydiveID = "com.openai.sky.dive"

func launchSkydive() -> NSRunningApplication {
    guard let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: skydiveID)
    else { fail("skydive_unavailable") }

    // Launch Services may resolve a different app with the same bundle ID.
    var code: SecStaticCode?
    var requirement: SecRequirement?
    let identity = #"anchor apple generic and identifier "com.openai.sky.dive" and certificate leaf[subject.OU] = "2DC432GLL2""#
    guard SecStaticCodeCreateWithPath(url as CFURL, [], &code) == errSecSuccess,
          let code,
          SecRequirementCreateWithString(identity as CFString, [], &requirement) == errSecSuccess,
          SecStaticCodeCheckValidity(code, [], requirement) == errSecSuccess
    else { fail("untrusted_skydive") }

    var finished = false
    var launched: NSRunningApplication?
    NSWorkspace.shared.openApplication(at: url, configuration: .init()) { app, _ in
        launched = app
        finished = true
    }
    let deadline = ProcessInfo.processInfo.systemUptime + 8
    while !finished && ProcessInfo.processInfo.systemUptime < deadline { pauseUI(0.05) }
    guard let launched, launched.bundleIdentifier == skydiveID,
          launched.bundleURL?.resolvingSymlinksInPath() == url.resolvingSymlinksInPath(),
          !launched.isTerminated else { fail("launch_failed") }
    return launched
}

func preparePanel(launchedHere: Bool) {
    var policy = StartupPolicy(launchedHere: launchedHere)
    var missingSince: TimeInterval?
    let deadline = ProcessInfo.processInfo.systemUptime + 18
    while ProcessInfo.processInfo.systemUptime < deadline {
        guard !apps[0].isTerminated else { fail("launch_failed") }
        let canMute = enabled("Stop Voice") == true
        let fields = instructionFields()
        guard fields.count <= 1 else { fail("not_ready") }
        let empty = fields.first.flatMap { (attr($0,"AXValue") as? String)?.isEmpty }
        let state = Snapshot(canStop: enabled("Stop Skydive"), voiceOff: enabled("Start Voice"),
                             empty: empty, visible: enabled("Hide Composer"))
        // A collapsed launcher can expose a window but no input or buttons.
        let collapsed = fields.isEmpty && state.visible == true && state.voiceOff == true
            && state.canStop == false && !canMute && windows().filter {
                str($0,"AXTitle") == "Skydive Launcher"
            }.count == 1 && !controls().contains {
                ["AXTextArea","AXTextField","AXButton"].contains(str($0,"AXRole"))
            }
        if collapsed {
            missingSince = missingSince ?? ProcessInfo.processInfo.systemUptime
        } else {
            missingSince = nil
        }
        let step = policy.next(state, canShow: enabled("Show Composer") == true, canMute: canMute, collapsed: missingSince.map { ProcessInfo.processInfo.systemUptime - $0 >= 1.5 } ?? false)
        let name: String
        switch step {
        case .ready: return
        case .blocked: fail("not_ready")
        case .wait:
            pauseUI(0.2)
            continue
        case .hide: name = "Hide Composer"
        case .show: name = "Show Composer"
        case .stopVoice: name = "Stop Voice"
        case .endStartupVoice:
            guard instructionFields().count == 1, let input = fields.first,
                  attr(input,"AXValue") as? String == "" else { fail("not_ready") }
            name = "Stop Skydive"
        }
        guard let item = menu(name), attr(item,"AXEnabled") as? Bool == true,
              AXUIElementPerformAction(item,"AXPress" as CFString) == .success
        else { fail("panel_action_failed") }
        pauseUI(0.35)
    }
    fail("panel_timeout")
}
