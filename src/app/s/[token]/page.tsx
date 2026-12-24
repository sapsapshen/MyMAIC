import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { firstRow, query } from '@/modules/kernel';
import type { ClassroomPayload } from '@/lib/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Shared classroom · MyMAIC',
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ token: string }>;
}

async function loadShared(token: string) {
  if (!/^shr_[a-f0-9]{36}$/.test(token)) return null;
  const result = await query<{ payload: ClassroomPayload; author: string | null }>(
    `SELECT c.payload, u.display_name AS author
       FROM classrooms c
       JOIN app_users u ON u.id = c.owner_user_id
      WHERE c.share_token = $1
      LIMIT 1`,
    [token],
  );
  return firstRow(result);
}

export default async function SharedClassroomPage({ params }: PageProps) {
  const { token } = await params;
  const row = await loadShared(token);
  if (!row) notFound();
  const classroom = row.payload;

  return (
    <main style={{ maxWidth: 880, margin: '0 auto', padding: '48px 20px 80px', fontFamily: 'system-ui, sans-serif', lineHeight: 1.7 }}>
      <p style={{ letterSpacing: '.16em', fontSize: 12, textTransform: 'uppercase', opacity: .65 }}>MyMAIC · shared classroom</p>
      <h1 style={{ fontSize: 34, lineHeight: 1.25, margin: '10px 0 8px' }}>{classroom.title}</h1>
      <p style={{ opacity: .72, marginTop: 0 }}>
        {classroom.subject || '课堂'} · {row.author ? `by ${row.author}` : ''} · {classroom.scenes?.length ?? 0} 个场景
      </p>

      <div style={{ display: 'grid', gap: 14, marginTop: 28 }}>
        {(classroom.scenes ?? []).map((scene, index) => (
          <section key={scene.id || index} style={{ border: '1px solid rgba(0,0,0,.12)', borderRadius: 12, padding: '16px 18px' }}>
            <h2 style={{ fontSize: 18, margin: '0 0 6px' }}>{index + 1}. {scene.title}</h2>
            <p style={{ margin: '0 0 8px', opacity: .82 }}>{scene.summary}</p>
            {scene.beats?.length ? (
              <ul style={{ margin: 0, paddingLeft: 20, opacity: .82 }}>
                {scene.beats.slice(0, 6).map((bullet, bulletIndex) => <li key={bulletIndex}>{bullet}</li>)}
              </ul>
            ) : null}
          </section>
        ))}
      </div>

      <div style={{ marginTop: 32, borderTop: '1px solid rgba(0,0,0,.12)', paddingTop: 20, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <Link href="/auth" style={{ background: 'var(--c-primary)', color: 'var(--c-on-primary)', padding: '10px 18px', borderRadius: 999, textDecoration: 'none' }}>
          在 MyMAIC 中打开
        </Link>
        <span style={{ opacity: .62, fontSize: 14 }}>这是只读分享页；登录后可使用课堂答疑与学习助手。</span>
      </div>
    </main>
  );
}
