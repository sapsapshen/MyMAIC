// ESM forbids `vi.spyOn` on live module exports, so we mock
// `node:child_process` at the loader level and inspect the spawned
// child's env.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EventEmitter } from "node:events";
const state = { calls: [] };
vi.mock("node:child_process", () => ({
    execFileSync: vi.fn(() => Buffer.from("11.0.0")),
    spawn: vi.fn((command, args, opts) => {
        state.calls.push({ command, args, env: opts?.env });
        const fake = new EventEmitter();
        setImmediate(() => fake.emit("close", 0, null));
        return fake;
    }),
}));
describe("hyperframes skills", () => {
    beforeEach(() => {
        state.calls = [];
        vi.resetModules();
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });
    it("sets GIT_CLONE_PROTECTION_ACTIVE=0 on the spawned skills CLI child (GH #316)", async () => {
        const { default: skillsCmd } = await import("./skills.js");
        await skillsCmd.run?.({ args: {}, rawArgs: [], cmd: skillsCmd });
        const first = state.calls[0];
        expect(first).toBeDefined();
        expect(first.command).toBe("npx");
        expect(first.args).toContain("skills");
        expect(first.args).toContain("add");
        expect(first.env?.GIT_CLONE_PROTECTION_ACTIVE).toBe("0");
    });
});
