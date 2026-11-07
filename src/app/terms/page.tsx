import { LegalPage } from '@/components/legal-page';

export const metadata = {
  // 页面语言只存在于浏览器，服务端 metadata 用语言中性的写法。
  title: 'MyMAIC — Terms',
};

export default function TermsPage() {
  return <LegalPage doc="terms" />;
}
