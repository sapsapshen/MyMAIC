import type { Metadata } from 'next';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ roomCode: string }>;
}): Promise<Metadata> {
  const { roomCode } = await params;
  return {
    title: `测评房间 ${roomCode}`,
    description: '凭房间码进入课堂测评，分步提交并如实声明 AI 使用。',
    // 房间码是临时凭据，不该被索引或预取到公网。
    robots: { index: false, follow: false, noarchive: true },
  };
}

export default function RoomLayout({ children }: { children: React.ReactNode }) {
  return children;
}
