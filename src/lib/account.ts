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
  preferredDomains: string[];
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

/**
 * 是否拥有 `admin` 角色（超管兜底）。
 *
 * 只用于「谁能看到运维级信息」这类**展示层**判断。真正的权限仍由
 * `app_permissions` 的 `admin.manage` 表达，这里是它的角色级快捷判断。
 */
export function isAdminSubject(subject: AccessSubject) {
  return Boolean(subject?.roles?.includes('admin'));
}

export function hasPaidTeacherAccess(subject: AccessSubject) {
  const roles = subject?.roles ?? [];
  const entitlements = subject?.entitlements ?? [];
  return roles.includes('teacher') && entitlements.includes('teacher');
}

/**
 * 谁能看到学习伴侣抽屉里的「自进化（PenguinHarness）/ 运行日志」。
 *
 * 这是**教师侧**的内部观测面（版本、最佳分、评估轮次、逐条 tick 日志），
 * 学生账号不该看到。口径沿用本仓对「教师权限」的既有定义 ——
 * `hasPaidTeacherAccess`（teacher 角色 + teacher 工作区授权），而不是
 * 只看 `roles`：注册时所有人都同时拿到 teacher 与 student 角色，单看角色
 * 等于对所有人可见。
 *
 * admin 作为超管兜底，保证内部运维账号不会因为没订阅而丢掉这块面板。
 */
export function canViewInternalDiagnostics(subject: AccessSubject) {
  return hasPaidTeacherAccess(subject) || isAdminSubject(subject);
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
