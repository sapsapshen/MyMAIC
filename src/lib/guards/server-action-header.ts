/**
 * Next.js identifies server actions by a fixed-length header value.
 * Requests that carry a malformed id are client-side noise (bots, stale
 * bundles) and must never reach the action handler, which logs a full error
 * for every one of them.
 */
export const SERVER_ACTION_ID_LENGTH = 42;

export function isMalformedServerActionHeader(
  method: string,
  actionId: string | null,
): boolean {
  return method === 'POST' && actionId !== null && actionId.length !== SERVER_ACTION_ID_LENGTH;
}
