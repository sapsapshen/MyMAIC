import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '机构席位与验收报告',
  description: '给学校、院系、培训机构与企业客户分配席位，并按周期生成可签发的验收报告。',
  alternates: { canonical: '/admin/organizations' },
  robots: { index: false, follow: false },
};

export default function OrganizationsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
