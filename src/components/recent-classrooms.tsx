'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { AuthSessionView } from '@/lib/account';
import { hasPaidTeacherAccess } from '@/lib/account';
import type { DemoClassroom, GeneratedClassroomVideo } from '@/lib/types';
import { sanitizeForUiLanguage } from '@/lib/ui-text-sanitizer';
import { loadGeneratedClassroomVideos, removeGeneratedClassroomVideo } from '@/lib/storage';

interface RecentClassroomsProps {
  classrooms: DemoClassroom[];
  language: 'zh-CN' | 'en-US' | 'es-ES';
}

export function RecentClassrooms({ classrooms, language }: RecentClassroomsProps) {
  const text = language === 'zh-CN'
    ? {
        sectionTitle: '视频回看',
        replayGeneratedVideo: '回看',
        downloadVideo: '下载视频',
        openClassroom: '进入课堂',
        generatedTag: 'AI 已生成',
        deleteVideo: '删除视频',
        confirmDeleteVideo: '确认删除这条视频回看吗？',
      }
    : language === 'es-ES'
      ? {
          sectionTitle: 'Videos generados',
          replayGeneratedVideo: 'Ver video',
          downloadVideo: 'Descargar video',
          openClassroom: 'Entrar al aula',
          generatedTag: 'Generado por IA',
          deleteVideo: 'Eliminar video',
          confirmDeleteVideo: '¿Eliminar este video generado?',
        }
    : {
        sectionTitle: 'Video Replays',
        replayGeneratedVideo: 'Replay',
        downloadVideo: 'Download video',
        openClassroom: 'Open classroom',
        generatedTag: 'AI generated',
        deleteVideo: 'Delete video',
        confirmDeleteVideo: 'Delete this video replay?',
      };

  const sanitizeText = (value: string, fallback: string) => (
    sanitizeForUiLanguage(value, fallback, language)
  );

  const dedupedClassrooms = useMemo(() => {
    const seen = new Set<string>();
    const result: DemoClassroom[] = [];

    for (const classroom of classrooms) {
      const keyword = `${classroom.title} ${classroom.subject}`.trim().toLowerCase();
      if (seen.has(keyword)) continue;
      seen.add(keyword);
      result.push(classroom);
    }

    return result;
  }, [classrooms]);

  const [generatedVideos, setGeneratedVideos] = useState<Record<string, GeneratedClassroomVideo>>({});
  const [authSession, setAuthSession] = useState<AuthSessionView | null>(null);

  useEffect(() => {
    const syncGeneratedVideos = () => {
      setGeneratedVideos(loadGeneratedClassroomVideos());
    };

    syncGeneratedVideos();
    window.addEventListener('storage', syncGeneratedVideos);
    window.addEventListener('focus', syncGeneratedVideos);
    return () => {
      window.removeEventListener('storage', syncGeneratedVideos);
      window.removeEventListener('focus', syncGeneratedVideos);
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadSession() {
      try {
        const response = await fetch('/api/auth/session', { cache: 'no-store' });
        const payload = await response.json().catch(() => null) as { session?: AuthSessionView } | null;
        if (active) {
          setAuthSession(payload?.session ?? null);
        }
      } catch {
        if (active) {
          setAuthSession(null);
        }
      }
    }

    void loadSession();
    return () => {
      active = false;
    };
  }, []);

  const classroomsWithGeneratedVideo = useMemo(
    () => dedupedClassrooms.filter((classroom) => Boolean(generatedVideos[classroom.id]?.outputUrl)),
    [dedupedClassrooms, generatedVideos],
  );
  const canDownloadGeneratedVideo = hasPaidTeacherAccess(authSession?.user);

  const handleDeleteVideo = (classroomId: string) => {
    const confirmed = window.confirm(text.confirmDeleteVideo);
    if (!confirmed) return;

    removeGeneratedClassroomVideo(classroomId);
    setGeneratedVideos((current) => {
      const next = { ...current };
      delete next[classroomId];
      return next;
    });
  };

  if (classroomsWithGeneratedVideo.length === 0) return null;

  return (
    <section style={{ marginTop: '10px' }}>
      <div className="section-rule" style={{ fontSize: '10px', marginBottom: '8px' }}>
        <span>{text.sectionTitle}</span>
      </div>
      <div className="card-grid--scroll" style={{ gap: '10px' }}>
        {classroomsWithGeneratedVideo.map((classroom) => {
          const generatedVideo = generatedVideos[classroom.id];
          const watchUrl = generatedVideo.outputUrl;
          const downloadUrl = `${watchUrl}${watchUrl.includes('?') ? '&' : '?'}download=1`;
          const subjectFallback = language === 'zh-CN' ? '通用课堂' : language === 'es-ES' ? 'General' : 'General';
          const titleFallback = language === 'zh-CN' ? '已生成课堂' : language === 'es-ES' ? 'Lección generada' : 'Generated lesson';
          const rawSubject = classroom.subject?.trim() || '';
          const rawTitle = classroom.title?.trim() || '';
          const normalizedSubject = rawSubject.toLowerCase();
          const normalizedTitle = rawTitle.toLowerCase();
          const localizedSubject = normalizedSubject === 'general'
            ? subjectFallback
            : sanitizeText(rawSubject, subjectFallback);
          const localizedTitle = normalizedTitle === 'generated lesson'
            ? titleFallback
            : sanitizeText(rawTitle, titleFallback);

          return (
            <article key={classroom.id} className="classroom-card classroom-card--compact" style={{ width: '220px' }}>
              <div className="classroom-card__media">
                <button
                  type="button"
                  className="classroom-card__delete"
                  aria-label={text.deleteVideo}
                  title={text.deleteVideo}
                  onClick={() => handleDeleteVideo(classroom.id)}
                >
                  ×
                </button>
                <div className="classroom-card__generated-wrap">
                  <video className="classroom-card__generated-player" controls preload="metadata" src={generatedVideo.outputUrl} />
                  <div className="classroom-card__video-meta">
                    <span className="classroom-card__video-duration">{text.generatedTag}</span>
                  </div>
                </div>
                <div className="classroom-card__badge">{localizedSubject}</div>
              </div>

              <div className="classroom-card__body">
                <h3>{localizedTitle}</h3>
                <div className="classroom-card__actions">
                  <a className="classroom-card__cta" href={watchUrl} target="_blank" rel="noreferrer">
                    {text.replayGeneratedVideo}
                  </a>
                  {canDownloadGeneratedVideo ? (
                    <a className="classroom-card__cta" href={downloadUrl} download>
                      {text.downloadVideo}
                    </a>
                  ) : null}
                  <Link href={`/classroom/${classroom.id}`} className="classroom-card__cta">
                    {text.openClassroom}
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
