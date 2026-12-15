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
