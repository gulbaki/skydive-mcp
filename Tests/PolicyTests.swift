import Foundation
import ApplicationServices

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
        for (responses, expected, pauses) in [
            ([AXError.cannotComplete, .cannotComplete, .success], AXError.success, 2),
            ([AXError.cannotComplete, .cannotComplete, .cannotComplete], .cannotComplete, 2),
            ([AXError.invalidUIElement], .invalidUIElement, 0),
            ([AXError.apiDisabled], .apiDisabled, 0)
        ] {
            var queue = responses
            var waits = 0
            let result = readAXAttribute({ queue.removeFirst() }, pause: { waits += 1 })
            precondition(result == expected && waits == pauses && queue.isEmpty)
        }
        var reads = 0
        let afterLaunch = readAXAttribute({
            reads += 1
            return reads == 5 ? .success : .cannotComplete
        }, pause: {}, startupPending: { true })
        precondition(afterLaunch == .success && reads == 5)
        let longGrapheme = "a" + String(repeating: "\u{0301}", count: 45)
        let valid = ["Türkçe: ı İ ğ Ğ ş Ş ç ö ü", "👨‍👩‍👧‍👦 ve 🇹🇷", longGrapheme,
                     String(repeating: "x", count: 500), String(repeating: "😀", count: 250)]
        for text in valid {
            precondition(validatedPrompt(Data(text.utf8)) == text)
            let chunks = keyboardChunks(text)
            precondition(chunks.joined() == text)
            precondition(chunks.allSatisfy { !$0.isEmpty && $0.utf16.count <= 20 })
        }
        for text in ["", " \t ", "a\nb", "a\rb", "a\0b", "a\u{0085}b", "a\u{2028}b", "a\u{2029}b",
                     String(repeating: "x", count: 501), String(repeating: "😀", count: 251)] {
            precondition(validatedPrompt(Data(text.utf8)) == nil)
        }
        precondition(validatedPrompt(Data([0xff, 0xfe])) == nil)
        precondition(validatedPrompt(Data(repeating: 0x61, count: 2001)) == nil)
        precondition(keyboardChunks("").isEmpty)
        precondition(keyboardChunks("a😀b", maximumUnits: 2) == ["a", "😀", "b"])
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
        let voice = Snapshot(canStop: true, voiceOff: false, empty: nil, visible: nil)
        let active = Snapshot(canStop: true, voiceOff: true, empty: true, visible: nil)
        let draft = Snapshot(canStop: true, voiceOff: true, empty: false, visible: true)
        let collapsed = Snapshot(canStop: false, voiceOff: true, empty: nil, visible: true)
        let hidden = Snapshot(canStop: false, voiceOff: true, empty: nil, visible: false)
        var warm = StartupPolicy(launchedHere: false)
        precondition(warm.next(voice, canShow: false, canMute: true) == .blocked)
        precondition(warm.next(active, canShow: false, canMute: false) == .blocked)
        precondition(warm.next(collapsed, canShow: false, canMute: false, collapsed: true) == .hide)
        precondition(warm.next(hidden, canShow: true, canMute: false) == .show)
        precondition(warm.next(collapsed, canShow: false, canMute: false, collapsed: true) == .wait)
        var cold = StartupPolicy(launchedHere: true)
        precondition(cold.next(active, canShow: false, canMute: false) == .wait)
        precondition(cold.next(voice, canShow: false, canMute: true) == .stopVoice)
        precondition(cold.next(voice, canShow: false, canMute: true) == .wait)
        precondition(cold.next(draft, canShow: false, canMute: false) == .blocked)
        precondition(cold.next(active, canShow: false, canMute: false) == .endStartupVoice)
        precondition(cold.next(active, canShow: false, canMute: false) == .wait)
        precondition(cold.next(Mock().snapshot(), canShow: false, canMute: false) == .ready)
        print("Startup, voice, draft and refresh checks passed")
        print("81 state combinations and write uncertainty passed")
        print("Bounded input, Turkish, ZWJ emoji and long-grapheme chunking passed")
    }
}
