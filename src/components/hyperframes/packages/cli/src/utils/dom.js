import { DOMParser } from "linkedom";
/**
 * Polyfill DOMParser on globalThis so @hyperframes/core's parseHtml works in Node.js.
 * Safe to call multiple times — only sets the global once.
 */
export function ensureDOMParser() {
    if (typeof globalThis.DOMParser === "undefined") {
        globalThis.DOMParser = DOMParser;
    }
}
