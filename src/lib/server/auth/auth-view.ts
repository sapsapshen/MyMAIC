import type { AuthSessionView } from '@/lib/account';
import { listRecentOrders, listUserSubscriptions } from '@/lib/server/billing/service';
import { claimsToUser, getRequestSession } from '@/lib/server/auth/session';

type SessionClaims = Awaited<ReturnType<typeof getRequestSession>>;

export async function buildAuthSessionView(claims: SessionClaims): Promise<AuthSessionView> {
  if (!claims) {
    return {
      authenticated: false,
      user: null,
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
    user: claimsToUser(claims),
    subscriptions,
    recentOrders,
  };
}