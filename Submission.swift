import Cocoa

func pauseUI(_ seconds: Double) {
    RunLoop.current.run(until: Date().addingTimeInterval(seconds))
}

func focused(_ input: AX) -> Bool {
    guard apps[0].isActive, NSWorkspace.shared.frontmostApplication == apps[0],
          attr(input, "AXFocused") as? Bool == true,
          let current = attr(root, "AXFocusedUIElement"), CFEqual(current, input),
          let win = attr(root, "AXFocusedWindow"), CFEqual(win, controls()[0]) else { return false }
    return true
}

func prepare(_ input: AX) {
    ensureTarget()
    if !focused(input) {
        mutationPossible = true
        guard apps[0].activate(options: []) else { return }
        // Activation is asynchronous. Let another foreground app keep control.
        let start = ProcessInfo.processInfo.systemUptime
        while !apps[0].isActive && ProcessInfo.processInfo.systemUptime - start < 2 {
            pauseUI(0.1)
        }
        guard apps[0].isActive else { return }
        guard !focused(input) else { return }
        ensureTarget()
        // An AX timeout may still have applied the action. Observe the result;
        // do not repeat it or fall back to a different submit gesture.
        _ = AXUIElementPerformAction(controls()[0], "AXRaise" as CFString)
        _ = AXUIElementSetAttributeValue(input, "AXFocused" as CFString, kCFBooleanTrue)
        let raised = ProcessInfo.processInfo.systemUptime
        while apps[0].isActive && !focused(input) && ProcessInfo.processInfo.systemUptime - raised < 2 {
            pauseUI(0.1)
        }
    }
}

// Keep the native editor's input state in sync. Never send global keys.
func typeDraft(_ text: String, into input: AX) {
    var prefix = ""
    for chunk in keyboardChunks(text) {
        ensureTarget()
        guard focused(input), attr(input,"AXValue") as? String == prefix,
              let down = CGEvent(keyboardEventSource: nil, virtualKey: 0, keyDown: true),
              let up = CGEvent(keyboardEventSource: nil, virtualKey: 0, keyDown: false)
        else { fail("typing_interrupted") }
        let units = Array(chunk.utf16)
        for event in [down, up] {
            // Release the same target's key even if it changes focus after
            // key-down. A key-up is not another submission attempt.
            ensureTarget()
            event.flags = []
            event.keyboardSetUnicodeString(stringLength: units.count, unicodeString: units)
            mutationPossible = true
            event.postToPid(apps[0].processIdentifier)
            usleep(40000)
        }
        prefix += chunk
        pauseUI(0.12)
    }
}

func submit(_ text: String, automatic: Bool) {
    ensureTarget()
    guard composer.snapshot().ready else { fail("not_ready") }
    let input = field()
    if automatic { prepare(input) }
    guard composer.snapshot().ready, CFEqual(field(), input),
          attr(input, "AXValue") as? String == "" else { fail("changed") }
    let canSend = automatic && focused(input) && CGPreflightPostEventAccess()
    if canSend {
        typeDraft(text, into: input)
    } else {
        ensureTarget()
        mutationPossible = true
        guard AXUIElementSetAttributeValue(input, "AXValue" as CFString, text as CFString) == .success
        else { fail("write_uncertain") }
    }
    pauseUI(0.45)
    guard str(input, "AXValue") == text else { fail("write_uncertain") }
    // Editing can transiently enable Stop. Never retry the key event.
    if canSend {
        let deadline = ProcessInfo.processInfo.systemUptime + 10
        while enabled("Stop Skydive") == true && ProcessInfo.processInfo.systemUptime < deadline {
            guard focused(input), str(input,"AXValue") == text else { break }
            pauseUI(0.35)
        }
    }
    guard canSend, enabled("Stop Skydive") == false, enabled("Start Voice") == true,
          CFEqual(field(), input), focused(input), str(input, "AXValue") == text,
          let down = CGEvent(keyboardEventSource: nil, virtualKey: 36, keyDown: true),
          let up = CGEvent(keyboardEventSource: nil, virtualKey: 36, keyDown: false)
    else {
        guard str(input, "AXValue") == text else { fail("draft_changed") }
        let event = !automatic ? "draft_verified" : (!canSend || !focused(input) ? "focus_unconfirmed" : "panel_not_idle")
        emit(["status": "waiting_for_user", "event": event])
        return
    }
    ensureTarget()
    guard focused(input), str(input, "AXValue") == text else { fail("draft_changed") }
    for event in [down, up] {
        ensureTarget()
        event.flags = []
        var cr: UniChar = 13
        event.keyboardSetUnicodeString(stringLength: 1, unicodeString: &cr)
        event.postToPid(apps[0].processIdentifier)
        usleep(65000)
    }
    pauseUI(1.2)
    let value = attr(input, "AXValue") as? String
    let event = value == "" ? "draft_cleared" : "delivery_uncertain"
    emit(["status": "unknown", "event": event])
}

// Diagnostic only. Do not read or persist notification payloads.
func observePanel() {
    let input = field()
    var observer: AXObserver?
    let created = AXObserverCreate(apps[0].processIdentifier, { _, _, name, _ in
        emit(["notification": name as String])
    }, &observer)
    guard created == .success, let observer else { fail("observer_unavailable") }
    for name in ["AXValueChanged", "AXLayoutChanged", "AXFocusedUIElementChanged",
                 "AXWindowCreated", "AXUIElementDestroyed", "AXAnnouncementRequested"] {
        let target = name == "AXValueChanged" ? input : root
        let rc = AXObserverAddNotification(observer, target, name as CFString, nil)
        emit(["registration": name, "code": rc.rawValue])
    }
    let source = AXObserverGetRunLoopSource(observer)
    CFRunLoopAddSource(CFRunLoopGetCurrent(), source, .defaultMode)
    withExtendedLifetime(observer) { pauseUI(6) }
    CFRunLoopRemoveSource(CFRunLoopGetCurrent(), source, .defaultMode)
}
