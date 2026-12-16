struct Snapshot {
    let canStop: Bool?
    let voiceOff: Bool?
    let empty: Bool?
    let visible: Bool?

    var ready: Bool {
        canStop == false && voiceOff == true && empty == true && visible == true
    }
}

protocol Composer {
    func snapshot() -> Snapshot
    func writeSample() -> Bool
}

func stage(_ composer: Composer) -> String {
    guard composer.snapshot().ready else { return "not_ready" }
    return composer.writeSample() ? "waiting_for_user" : "unknown"
}

enum PanelStep: Equatable {
    case wait, hide, show, stopVoice, endStartupVoice, ready, blocked
}

struct StartupPolicy {
    let launchedHere: Bool
    private var muted = false
    private var ended = false
    private var shown = false
    private var refreshed = false

    init(launchedHere: Bool) { self.launchedHere = launchedHere }

    mutating func next(_ state: Snapshot, canShow: Bool, canMute: Bool, collapsed: Bool = false) -> PanelStep {
        if canMute {
            guard launchedHere else { return .blocked }
            if muted { return .wait }
            muted = true
            return .stopVoice
        }
        if state.empty == false { return .blocked }
        if state.ready { return .ready }
        if state.canStop == true {
            guard launchedHere else { return .blocked }
            if muted && !ended && state.voiceOff == true && state.empty == true {
                ended = true
                return .endStartupVoice
            }
            return .wait
        }
        if collapsed && !refreshed && state.visible == true && state.empty == nil
            && state.canStop == false && state.voiceOff == true {
            refreshed = true
            shown = false
            return .hide
        }
        if canShow && !shown && state.canStop == false && state.voiceOff == true {
            shown = true
            return .show
        }
        return .wait
    }
}
