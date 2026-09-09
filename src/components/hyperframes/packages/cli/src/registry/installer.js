/**
 * Registry installer — copies item files into a destination project.
 *
 * The top-level directory used under the source registry is determined by the
 * item's `type` (examples/blocks/components). Target paths are validated at
 * runtime to reject traversal even if the registry JSON schema was bypassed.
 */
import { resolve, relative, isAbsolute } from "node:path";
import { fetchItemFile, DEFAULT_REGISTRY_URL } from "./remote.js";
/**
 * Reject target paths that would escape `destDir`. Mirrors the pattern check
 * in `packages/core/schemas/registry-item.json#files.items.target`, but runs at
 * install time so a registry that bypasses schema validation still can't write
 * outside the project.
 */
export function assertSafeTarget(destDir, target) {
    if (isAbsolute(target)) {
        throw new Error(`Unsafe target "${target}": absolute paths are not allowed.`);
    }
    if (/(^|[/\\])\.\.([/\\]|$)/.test(target)) {
        throw new Error(`Unsafe target "${target}": path segments may not contain "..".`);
    }
    if (/^[A-Za-z]:[/\\]/.test(target)) {
        throw new Error(`Unsafe target "${target}": Windows drive letters are not allowed.`);
    }
    const resolved = resolve(destDir, target);
    const rel = relative(resolve(destDir), resolved);
    if (rel.startsWith("..") || isAbsolute(rel)) {
        throw new Error(`Unsafe target "${target}": resolves outside destDir ${destDir}.`);
    }
}
/**
 * Install a resolved `RegistryItem` into `destDir` by fetching each file in
 * parallel and writing it to its validated target path.
 */
export async function installItem(item, options) {
    const baseUrl = options.baseUrl ?? DEFAULT_REGISTRY_URL;
    const destDir = resolve(options.destDir);
    // Validate all targets up-front so a malformed item fails before any write.
    for (const file of item.files) {
        assertSafeTarget(destDir, file.target);
    }
    const written = await Promise.all(item.files.map(async (file) => {
        const destPath = resolve(destDir, file.target);
        await fetchItemFile(item, file, destPath, baseUrl);
        return destPath;
    }));
    return { written };
}
