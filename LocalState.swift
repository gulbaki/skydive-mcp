import Foundation
import Darwin

// Lock a stable per-user inode, not the executable (which changes on rebuild).
// Keep the descriptor open for this short-lived bridge's entire lifetime.
func acquireBridgeLock() -> Int32 {
    let fallback = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/Application Support/skydive-mcp").path
    var path = ProcessInfo.processInfo.environment["SKYDIVE_STATE_DIR"] ?? fallback
    while path.count > 1 && path.hasSuffix("/") { path.removeLast() }
    guard path.hasPrefix("/"), !path.contains("\0"),
          !path.split(separator: "/").contains(where: { $0 == "." || $0 == ".." })
    else { fail("state_directory_unsafe") }
    var existing = stat()
    if lstat(path, &existing) != 0 {
        guard errno == ENOENT else { fail("state_directory_unavailable") }
        do {
            try FileManager.default.createDirectory(atPath: path, withIntermediateDirectories: true,
                                                    attributes: [.posixPermissions: 0o700])
        } catch {
            fail("state_directory_unavailable")
        }
    }
    let directory = Darwin.open(path, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC)
    guard directory >= 0 else { fail("state_directory_unsafe") }
    defer { Darwin.close(directory) }
    var info = stat()
    guard fstat(directory, &info) == 0,
          info.st_mode & mode_t(S_IFMT) == mode_t(S_IFDIR),
          info.st_uid == geteuid(), info.st_mode & 0o077 == 0 else {
        fail("state_directory_unsafe")
    }
    let descriptor = openat(directory, "bridge.lock", O_RDWR | O_CREAT | O_NOFOLLOW | O_CLOEXEC, 0o600)
    guard descriptor >= 0 else { fail("bridge_lock_unavailable") }
    guard fstat(descriptor, &info) == 0,
          info.st_mode & mode_t(S_IFMT) == mode_t(S_IFREG),
          info.st_uid == geteuid(), info.st_mode & 0o077 == 0, info.st_nlink == 1 else {
        Darwin.close(descriptor)
        fail("bridge_lock_unsafe")
    }
    guard flock(descriptor, LOCK_EX | LOCK_NB) == 0 else {
        Darwin.close(descriptor)
        fail("busy")
    }
    return descriptor
}

// Reading until EOF is necessary because a pipe may deliver the prompt in parts.
// Bound bytes as well as UTF-16 length before doing any UI work.
func readPrompt() -> String {
    var data = Data()
    do {
        while let part = try FileHandle.standardInput.read(upToCount: 2001 - data.count), !part.isEmpty {
            data.append(part)
            guard data.count <= 2000 else { fail("invalid_input") }
        }
    } catch {
        fail("invalid_input")
    }
    guard let text = validatedPrompt(data) else { fail("invalid_input") }
    return text
}
