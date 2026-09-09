export type WorkspaceAudience = 'teacher' | 'student';
export type UserRole = WorkspaceAudience | 'admin';
export type PaymentProviderId = 'paypal' | 'alipay' | 'wechat';

export interface BillingPlanSummary {
  id: string;
  code: string;
  audience: WorkspaceAudience;
  intervalUnit: 'month';
  currency: string;
  amountMinor: number;
  name: string;
  description: string;
  active: boolean;
}

export interface SubscriptionSummary {
  id: string;
  provider: PaymentProviderId;
  status: 'active' | 'past_due' | 'canceled' | 'incomplete';
  plan: BillingPlanSummary;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
}

export interface PaymentOrderSummary {
  id: string;
  provider: PaymentProviderId;
  status: 'pending' | 'paid' | 'failed' | 'canceled';
  amountMinor: number;
  currency: string;
  checkoutUrl: string | null;
  createdAt: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string | null;
  preferredLanguage: 'zh-CN' | 'en-US' | 'es-ES';
  roles: UserRole[];
  entitlements: WorkspaceAudience[];
}

export interface AuthSessionView {
  authenticated: boolean;
  user: AuthenticatedUser | null;
  subscriptions: SubscriptionSummary[];
  recentOrders: PaymentOrderSummary[];
}

type AccessSubject = {
  roles?: UserRole[] | null;
  entitlements?: WorkspaceAudience[] | null;
} | null | undefined;

export function hasPaidWorkspaceAccess(subject: AccessSubject) {
  return Boolean(subject?.entitlements?.length);
}

export function hasPaidTeacherAccess(subject: AccessSubject) {
  const roles = subject?.roles ?? [];
  const entitlements = subject?.entitlements ?? [];
  return roles.includes('teacher') && entitlements.includes('teacher');
}

export interface CheckoutIntentResult {
  orderId: string;
  provider: PaymentProviderId;
  checkoutUrl: string | null;
  status: 'pending' | 'paid';
  message: string;
  displayMode?: 'redirect' | 'qr';
  qrContent?: string | null;
  providerReference?: string | null;
}
