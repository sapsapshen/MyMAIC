/**
 * 数电票开票申请：DB 编排层。
 *
 * 申请必须挂在**本人且已支付**的订单上；同一订单同时只允许一张有效申请。
 * 实际开票走线下税控流程，这里只负责受理与状态追踪。
 */

import { randomUUID } from 'node:crypto';
import { firstRow, query } from '@/modules/kernel';
import type { PaymentOrderSummary } from '@/lib/account';
import {
  normalizeInvoiceRequestFields,
  validateInvoiceRequestFields,
  type InvoiceRequestFields,
  type InvoiceTitleType,
} from '@/lib/billing/invoice-fields.ts';

export class InvoiceRequestError extends Error {
  code: 'ORDER_NOT_FOUND' | 'ORDER_NOT_PAID' | 'INVOICE_EXISTS' | 'INVALID_FIELDS';
  issues?: Array<{ field: string; message: string }>;

  constructor(
    message: string,
    code: InvoiceRequestError['code'],
    issues?: InvoiceRequestError['issues'],
  ) {
    super(message);
    this.name = 'InvoiceRequestError';
    this.code = code;
    this.issues = issues;
  }
}

export interface InvoiceRequestSummary {
  id: string;
  orderId: string;
  status: 'pending' | 'issued' | 'canceled';
  titleType: InvoiceTitleType;
  buyerTitle: string;
  taxId: string | null;
  email: string;
  amountMinor: number;
  currency: string;
  remark: string | null;
  createdAt: string;
}

interface InvoiceRow {
  id: string;
  order_id: string;
  status: 'pending' | 'issued' | 'canceled';
  title_type: InvoiceTitleType;
  buyer_title: string;
  tax_id: string | null;
  email: string;
  amount_minor: number;
  currency: string;
  remark: string | null;
  created_at: Date;
}

function mapInvoice(row: InvoiceRow): InvoiceRequestSummary {
  return {
    id: row.id,
    orderId: row.order_id,
    status: row.status,
    titleType: row.title_type,
    buyerTitle: row.buyer_title,
    taxId: row.tax_id,
    email: row.email,
    amountMinor: row.amount_minor,
    currency: row.currency,
    remark: row.remark,
    createdAt: row.created_at.toISOString(),
  };
}

export async function createInvoiceRequest(
  userId: string,
  fields: InvoiceRequestFields,
): Promise<InvoiceRequestSummary> {
  const issues = validateInvoiceRequestFields(fields);
  if (issues.length > 0) {
    throw new InvoiceRequestError('invoice fields failed validation', 'INVALID_FIELDS', issues);
  }
  const normalized = normalizeInvoiceRequestFields(fields);

  // 订单必须属于本人且已支付 —— 这两个条件在一条 SQL 里同时收紧。
  const orderResult = await query<{ id: string; status: string; amount_minor: number; currency: string }>(
    `
      SELECT id, status, amount_minor, currency
      FROM payment_orders
      WHERE id = $1 AND user_id = $2
      LIMIT 1
    `,
    [normalized.orderId, userId],
  );
  const order = firstRow(orderResult);
  if (!order) {
    throw new InvoiceRequestError('order not found for this account', 'ORDER_NOT_FOUND');
  }
  if (order.status !== 'paid') {
    throw new InvoiceRequestError('invoice requests require a paid order', 'ORDER_NOT_PAID');
  }

  const existing = await query<InvoiceRow>(
    `SELECT * FROM billing_invoices WHERE order_id = $1 AND status <> 'canceled' LIMIT 1`,
    [normalized.orderId],
  );
  const existingRow = firstRow(existing);
  if (existingRow) {
    throw new InvoiceRequestError('this order already has an invoice request', 'INVOICE_EXISTS');
  }

  const id = `inv_${randomUUID()}`;
  const inserted = await query<InvoiceRow>(
    `
      INSERT INTO billing_invoices
        (id, order_id, user_id, status, title_type, buyer_title, tax_id, email, amount_minor, currency, remark)
      VALUES ($1, $2, $3, 'pending', $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
    `,
    [
      id,
      normalized.orderId,
      userId,
      normalized.titleType,
      normalized.buyerTitle,
      normalized.taxId,
      normalized.email,
      order.amount_minor,
      order.currency,
      normalized.remark,
    ],
  );
  const row = firstRow(inserted);
  if (!row) {
    throw new InvoiceRequestError('failed to persist invoice request', 'INVALID_FIELDS');
  }
  return mapInvoice(row);
}

export async function listInvoiceRequests(userId: string): Promise<InvoiceRequestSummary[]> {
  const result = await query<InvoiceRow>(
    `
      SELECT i.id, i.order_id, i.status, i.title_type, i.buyer_title, i.tax_id,
             i.email, i.amount_minor, i.currency, i.remark, i.created_at
      FROM billing_invoices i
      WHERE i.user_id = $1
      ORDER BY i.created_at DESC
      LIMIT 20
    `,
    [userId],
  );
  return result.rows.map(mapInvoice);
}
