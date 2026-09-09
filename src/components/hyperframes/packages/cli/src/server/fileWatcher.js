import { watch } from "node:fs";
const WATCHED_EXTENSIONS = new Set([".html", ".css", ".js", ".json"]);
const DEBOUNCE_MS = 300;
export function createProjectWatcher(projectDir) {
    const listeners = new Set();
    let debounceTimer = null;
    let watcher = null;
    try {
        watcher = watch(projectDir, { recursive: true }, (_event, filename) => {
            if (!filename)
                return;
            const ext = "." + filename.split(".").pop()?.toLowerCase();
            if (!WATCHED_EXTENSIONS.has(ext))
                return;
            if (debounceTimer)
                clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                for (const fn of listeners) {
                    fn(filename);
                }
            }, DEBOUNCE_MS);
        });
    }
    catch {
        // fs.watch may fail on some platforms — degrade gracefully (no auto-refresh)
    }
    return {
        addListener(fn) {
            listeners.add(fn);
        },
        removeListener(fn) {
            listeners.delete(fn);
        },
        close() {
            if (debounceTimer)
                clearTimeout(debounceTimer);
            watcher?.close();
            listeners.clear();
        },
    };
}
