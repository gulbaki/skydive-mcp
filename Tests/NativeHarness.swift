import Foundation
import Darwin

// Exercises the production lock/parser without AppKit, TCC or a Skydive session.
func output(_ value: [String: String]) {
    var data = try! JSONSerialization.data(withJSONObject: value)
    data.append(0x0a)
    FileHandle.standardOutput.write(data)
}
func fail(_ reason: String) -> Never {
    output(["reason": reason])
    exit(1)
}

@main
struct NativeHarness {
    static func main() {
        // This test program must never touch the real per-user state directory.
        guard ProcessInfo.processInfo.environment["SKYDIVE_STATE_DIR"] != nil else { fail("test_state_required") }
        switch CommandLine.arguments.dropFirst().first ?? "" {
        case "lock":
            let descriptor = acquireBridgeLock()
            output(["event": "locked"])
            _ = FileHandle.standardInput.readData(ofLength: 1)
            Darwin.close(descriptor)
        case "read":
            _ = readPrompt()
            output(["event": "valid_input"])
        default:
            fail("invalid_command")
        }
    }
}
