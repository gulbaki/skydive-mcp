import Cocoa
import Security

let skydiveID = "com.openai.sky.dive"
let skydiveIdentity = #"anchor apple generic and identifier "com.openai.sky.dive" and certificate leaf[subject.OU] = "2DC432GLL2""#

func signingRequirement() -> SecRequirement? {
    var requirement: SecRequirement?
    guard SecRequirementCreateWithString(skydiveIdentity as CFString, [], &requirement) == errSecSuccess
    else { return nil }
    return requirement
}

// Bundle IDs are self-declared. Validate the running code even when another
// process launched Skydive, then recheck it immediately before mutations.
func trustedApplication(_ app: NSRunningApplication) -> Bool {
    guard !app.isTerminated, app.bundleIdentifier == skydiveID,
          let requirement = signingRequirement() else { return false }
    var code: SecCode?
    let attributes = [kSecGuestAttributePid as String: NSNumber(value: app.processIdentifier)] as CFDictionary
    guard SecCodeCopyGuestWithAttributes(nil, attributes, [], &code) == errSecSuccess, let code
    else { return false }
    return SecCodeCheckValidity(code, [], requirement) == errSecSuccess
}

// NSWorkspace delivers its completion on a concurrent queue. A run-loop wait
// alone does not synchronize captured variables between that queue and us.
private final class LaunchResult: @unchecked Sendable {
    private let lock = NSLock()
    private var finished = false
    private var application: NSRunningApplication?

    func complete(_ app: NSRunningApplication?) {
        lock.lock()
        defer { lock.unlock() }
        application = app
        finished = true
    }

    func snapshot() -> (finished: Bool, application: NSRunningApplication?) {
        lock.lock()
        defer { lock.unlock() }
        return (finished, application)
    }
}

func launchSkydive() -> NSRunningApplication {
    guard let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: skydiveID)
    else { fail("skydive_unavailable") }

    // Launch Services may resolve a different app with the same bundle ID.
    var code: SecStaticCode?
    guard SecStaticCodeCreateWithPath(url as CFURL, [], &code) == errSecSuccess,
          let code, let requirement = signingRequirement(),
          SecStaticCodeCheckValidity(code, [], requirement) == errSecSuccess
    else { fail("untrusted_skydive") }

    let result = LaunchResult()
    // A failed/timed-out launch may still have started Skydive or startup voice.
    mutationPossible = true
    NSWorkspace.shared.openApplication(at: url, configuration: .init()) { app, _ in
        result.complete(app)
    }
    let deadline = ProcessInfo.processInfo.systemUptime + 8
    while !result.snapshot().finished && ProcessInfo.processInfo.systemUptime < deadline { pauseUI(0.05) }
    guard let launched = result.snapshot().application, launched.bundleIdentifier == skydiveID,
          launched.bundleURL?.resolvingSymlinksInPath() == url.resolvingSymlinksInPath(),
          !launched.isTerminated else { fail("launch_failed") }
    return launched
}

func preparePanel(launchedHere: Bool) {
    var policy = StartupPolicy(launchedHere: launchedHere)
    var missingSince: TimeInterval?
    let deadline = ProcessInfo.processInfo.systemUptime + 22
    startupReadDeadline = deadline
    defer { startupReadDeadline = 0 }
    if launchedHere {
        // Let Launch Services finish before walking the dynamic AX menu.
        while !apps[0].isFinishedLaunching && ProcessInfo.processInfo.systemUptime < deadline {
            ensureTarget()
            pauseUI(0.2)
        }
        pauseUI(0.5)
    }
    while ProcessInfo.processInfo.systemUptime < deadline {
        ensureTarget()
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
        ensureTarget()
        guard let item = menu(name), attr(item,"AXEnabled") as? Bool == true
        else { fail("panel_action_failed") }
        mutationPossible = true
        guard AXUIElementPerformAction(item,"AXPress" as CFString) == .success else { fail("panel_action_failed") }
        pauseUI(0.35)
    }
    fail("panel_timeout")
}
