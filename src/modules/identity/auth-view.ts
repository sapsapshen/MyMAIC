import type { AuthSessionView } from '@/lib/account';
import { listRecentOrders, listUserSubscriptions } from '@/modules/billing';
import { claimsToUser, getRequestSession } from '@/modules/identity';

type SessionClaims = Awaited<ReturnType<typeof getRequestSession>>;

export interface BuildAuthSessionViewOptions {
  /** Skip subscription/order queries — enough for nav chrome and pricing entitlement chips. */
  lite?: boolean;
}

export async function buildAuthSessionView(
  claims: SessionClaims,
  options: BuildAuthSessionViewOptions = {},
): Promise<AuthSessionView> {
  if (!claims) {
    return {
      authenticated: false,
      user: null,
      subscriptions: [],
      recentOrders: [],
    };
  }

  // claimsToUser carries preferredDomains from the session into every view.
  const user = claimsToUser(claims);

  if (options.lite) {
    return {
      authenticated: true,
      user,
      subscriptions: [],
      recentOrders: [],
    };
  }

  const [subscriptions, recentOrders] = await Promise.all([
    listUserSubscriptions(claims.uid),
    listRecentOrders(claims.uid),
  ]);

  return {
    authenticated: true,
    user,
    subscriptions,
    recentOrders,
  };
}