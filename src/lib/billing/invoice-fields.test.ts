import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeInvoiceRequestFields, validateInvoiceRequestFields } from './invoice-fields.ts';

describe('validateInvoiceRequestFields', () => {
  const base = {
    orderId: 'ord_1',
    titleType: 'company' as const,
    buyerTitle: '上海某某学校',
    taxId: '91310000MA1FL0822X',
    email: 'finance@school.edu.cn',
  };

  it('accepts a complete company request', () => {
    assert.deepEqual(validateInvoiceRequestFields(base), []);
  });

  it('accepts a personal request without a tax id', () => {
    assert.deepEqual(
      validateInvoiceRequestFields({ ...base, titleType: 'personal', taxId: null }),
      [],
    );
  });

  it('requires a tax id for company titles', () => {
    const issues = validateInvoiceRequestFields({ ...base, taxId: '' });
    assert.ok(issues.some((issue) => issue.field === 'taxId'));
  });

  it('rejects a malformed tax id', () => {
    const issues = validateInvoiceRequestFields({ ...base, taxId: 'TAX!!' });
    assert.ok(issues.some((issue) => issue.field === 'taxId'));
  });

  it('requires a valid delivery email', () => {
    for (const email of ['', 'not-an-email']) {
      const issues = validateInvoiceRequestFields({ ...base, email });
      assert.ok(issues.some((issue) => issue.field === 'email'), email);
    }
  });

  it('requires the buyer title and the order id', () => {
    const issues = validateInvoiceRequestFields({ ...base, buyerTitle: '', orderId: '' });
    const fields = new Set(issues.map((issue) => issue.field));
    assert.ok(fields.has('buyerTitle'));
    assert.ok(fields.has('orderId'));
  });
});

describe('normalizeInvoiceRequestFields', () => {
  it('trims fields and collapses empty tax id / remark to null', () => {
    assert.deepEqual(
      normalizeInvoiceRequestFields({
        orderId: ' ord_1 ',
        titleType: 'company',
        buyerTitle: ' 某某学校 ',
        taxId: '  ',
        email: ' a@b.cn ',
        remark: ' 需要增值税专票 ',
      }),
      {
        orderId: 'ord_1',
        titleType: 'company',
        buyerTitle: '某某学校',
        taxId: null,
        email: 'a@b.cn',
        remark: '需要增值税专票',
      },
    );
  });
});
