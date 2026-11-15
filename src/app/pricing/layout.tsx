import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '订阅与定价',
  description:
    'MyMAIC 教师月付 ¥199、学生月付 ¥49，支持支付宝、微信支付与 PayPal；学校与团队可申请席位包、对公合同与数电票。',
  alternates: { canonical: '/pricing' },
  openGraph: {
    type: 'website',
    title: 'MyMAIC 订阅与定价',
    description: '教师与学生分层月付；支付宝、微信支付、PayPal；机构采购与数电票。',
  },
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
