/**
 * 数电票开票申请的字段校验（纯函数，零依赖，可被 node --test 加载）。
 *
 * DB 编排在 modules/billing/invoices.ts；这里只回答「这组开票字段能不能受理」。
 */

export type InvoiceTitleType = 'personal' | 'company';

export interface InvoiceRequestFields {
  orderId: string;
  titleType: InvoiceTitleType;
  buyerTitle: string;
  taxId?: string | null;
  email: string;
  remark?: string | null;
}

export interface InvoiceFieldIssue {
  field: string;
  message: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TAX_ID_RE = /^[0-9A-HJ-NPQRTUWXY]{15,20}$/; // 统一社会信用代码 18 位，放宽到 15-20 容错
const MAX_TITLE = 120;
const MAX_REMARK = 200;

export function validateInvoiceRequestFields(
  fields: Partial<InvoiceRequestFields>,
): InvoiceFieldIssue[] {
  const issues: InvoiceFieldIssue[] = [];

  if (!fields.orderId || typeof fields.orderId !== 'string') {
    issues.push({ field: 'orderId', message: 'missing order' });
  }

  const titleType = fields.titleType ?? 'company';
  if (titleType !== 'personal' && titleType !== 'company') {
    issues.push({ field: 'titleType', message: 'must be personal or company' });
  }

  const buyerTitle = (fields.buyerTitle ?? '').trim();
  if (!buyerTitle) {
    issues.push({ field: 'buyerTitle', message: 'invoice title is required' });
  } else if (buyerTitle.length > MAX_TITLE) {
    issues.push({ field: 'buyerTitle', message: `title longer than ${MAX_TITLE}` });
  }

  const taxId = (fields.taxId ?? '').trim();
  if (titleType === 'company') {
    if (!taxId) {
      issues.push({ field: 'taxId', message: 'company invoices require a tax id' });
    } else if (!TAX_ID_RE.test(taxId.toUpperCase())) {
      issues.push({ field: 'taxId', message: 'tax id does not look like a unified social credit code' });
    }
  }

  const email = (fields.email ?? '').trim();
  if (!email || !EMAIL_RE.test(email)) {
    issues.push({ field: 'email', message: 'a valid delivery email is required' });
  }

  const remark = (fields.remark ?? '').trim();
  if (remark.length > MAX_REMARK) {
    issues.push({ field: 'remark', message: `remark longer than ${MAX_REMARK}` });
  }

  return issues;
}

export function normalizeInvoiceRequestFields(fields: InvoiceRequestFields) {
  return {
    orderId: fields.orderId.trim(),
    titleType: fields.titleType,
    buyerTitle: fields.buyerTitle.trim(),
    taxId: (fields.taxId ?? '').trim() || null,
    email: fields.email.trim(),
    remark: (fields.remark ?? '').trim() || null,
  };
}
