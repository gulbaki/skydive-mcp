final class Mock: Composer {
    var state = Snapshot(canStop: false, voiceOff: true, empty: true, visible: true)
    var writes = 0
    var verified = true
    func snapshot() -> Snapshot { state }
    func writeSample() -> Bool {
        writes += 1
        state = Snapshot(canStop: false, voiceOff: true, empty: false, visible: true)
        return verified
    }
}

@main
struct Tests {
    static func main() {
        let values: [Bool?] = [true, false, nil]
        for stop in values {
            for voice in values {
                for empty in values {
                    for visible in values {
                        let mock = Mock()
                        mock.state = Snapshot(canStop: stop, voiceOff: voice, empty: empty, visible: visible)
                        let allowed = stop == false && voice == true && empty == true && visible == true
                        precondition(stage(mock) == (allowed ? "waiting_for_user" : "not_ready"))
                        precondition(stage(mock) == "not_ready")
                        precondition(mock.writes == (allowed ? 1 : 0))
                    }
                }
            }
        }
        let mock = Mock()
        mock.verified = false
        precondition(stage(mock) == "unknown" && mock.writes == 1)
        print("81 state combinations and write uncertainty passed")
    }
}
