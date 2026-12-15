// Read-only NSWorkspace check. No window titles or unrelated process names.
ObjC.import("AppKit")
function run(names) {
    const workspace = $.NSWorkspace.sharedWorkspace
    const front = workspace.frontmostApplication
    if (!front || !front.bundleURL) throw Error("Workspace unavailable")
    const apps = ObjC.unwrap(workspace.runningApplications)
    return JSON.stringify(names.map(name => {
        const path = "/System/Applications/" + name + ".app"
        if (ObjC.unwrap(front.bundleURL.path) === path) return "front"
        return apps.some(a => a.bundleURL && ObjC.unwrap(a.bundleURL.path) === path) ? "open" : "closed"
    }))
}
