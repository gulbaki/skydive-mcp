import Foundation
import ApplicationServices

// Never repeat an AX action or a key event. Only a timed-out observation can
// be retried, and a persistent error must not become an empty field.
func readAXAttribute(_ read: () -> AXError, pause: () -> Void, startupPending: () -> Bool = { false }) -> AXError {
    var result = read()
    for attempt in 0..<48 {
        guard result == .cannotComplete, attempt < 2 || startupPending() else { break }
        pause()
        result = read()
    }
    return result
}

// Keep the native CLI's policy in sync with the MCP schema. Format characters
// such as the zero-width joiner are valid parts of emoji; C0/C1 controls and
// Unicode line/paragraph separators are not valid one-line instructions.
func validatedPrompt(_ data: Data) -> String? {
    guard data.count <= 2000, let text = String(data: data, encoding: .utf8),
          !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
          text.utf16.count <= 500,
          !text.unicodeScalars.contains(where: {
              $0.properties.generalCategory == .control || $0.value == 0x2028 || $0.value == 0x2029
          }) else { return nil }
    return text
}

// A grapheme can be longer than one keyboard event's 20 UTF-16 units (for
// example, many combining marks). Split on scalar boundaries instead, so a
// surrogate pair is never cut and every valid input makes progress.
func keyboardChunks(_ text: String, maximumUnits: Int = 20) -> [String] {
    precondition(maximumUnits >= 2)
    var chunks: [String] = []
    var chunk = ""
    var units = 0
    for scalar in text.unicodeScalars {
        let size = scalar.value > 0xffff ? 2 : 1
        if units + size > maximumUnits {
            chunks.append(chunk)
            chunk = ""
            units = 0
        }
        chunk.unicodeScalars.append(scalar)
        units += size
    }
    if !chunk.isEmpty { chunks.append(chunk) }
    return chunks
}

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
