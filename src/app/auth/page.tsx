import { Suspense } from 'react';
import { AuthForm } from './AuthForm';
import { AmbientImageCarousel } from '@/components/ambient-image-carousel';
import { ShinyText } from '@/components/rb-effects';
import { SubscribeFooter } from '@/components/subscribe-footer';

const AUTH_CAROUSEL = [
  { src: '/images/campus/Mansueto Reading Room.jpg', alt: 'University library reading room' },
  { src: '/images/campus/20161004_campus_3773.jpg', alt: 'University campus walkway' },
  { src: '/images/campus/chicago-usa-april-scenic-view-university-campus-featuring-gothic-architecture-pathways-trees-line-grassy-area-385212043.webp', alt: 'Gothic university campus' },
  { src: '/images/campus/images.jpg', alt: 'Campus academic atmosphere' },
];

export default function AuthPage() {
  return (
    <div className="drexel-auth-shell">
      <div className="drexel-auth-shell__brand" aria-hidden="true">
        <AmbientImageCarousel images={AUTH_CAROUSEL} asBackground overlay="scrim" />
        <div className="drexel-auth-shell__brand-copy drx-reveal drx-d2">
          <h2 className="drexel-auth-shell__title"><ShinyText>AI 原生互动教学平台</ShinyText></h2>
          <p className="drexel-auth-shell__text">
            多智能体课堂系统，为你打造沉浸式、个性化的学习旅程。登录后即可管理工作台、课堂与生成资产。
          </p>
        </div>
      </div>
      <div className="drexel-auth-shell__form drx-fade drx-d3">
        <Suspense>
          <AuthForm />
        </Suspense>
      </div>
      <style>{`
        .drexel-auth-shell {
          display: grid;
          grid-template-columns: 1.1fr 0.9fr;
          min-height: calc(100dvh - 72px);
          background: var(--drexel-paper-warm, #f7f5f0);
        }
        .drexel-auth-shell__brand {
          position: relative;
          overflow: hidden;
          isolation: isolate;
          min-height: 320px;
        }
        .drexel-auth-shell__brand-bg {
          position: absolute;
          inset: 0;
          z-index: -2;
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center;
        }
        .drexel-auth-shell__brand-scrim {
          position: absolute;
          inset: 0;
          z-index: -1;
          background: linear-gradient(180deg, rgba(7,41,77,0.55) 0%, rgba(5,29,58,0.82) 100%);
        }
        .drexel-auth-shell__brand-copy {
          position: relative;
          z-index: 1;
          display: flex;
          flex-direction: column;
          justify-content: flex-end;
          gap: 14px;
          padding: clamp(40px, 6dvh, 64px);
          color: #fff;
          max-width: 520px;
        }
        .drexel-auth-shell__eyebrow {
          display: inline-flex;
          width: fit-content;
          padding: 5px 12px;
          border-radius: 4px;
          background: var(--drexel-gold, #ffc600);
          color: var(--drexel-navy-deep, #051d3a);
          font-size: 0.72rem;
          font-weight: 800;
          letter-spacing: 0.14em;
          text-transform: uppercase;
        }
        .drexel-auth-shell__title {
          margin: 0;
          font-size: clamp(1.8rem, 3.5vw, 2.6rem);
          font-weight: 800;
          line-height: 1.1;
          letter-spacing: -0.02em;
          text-shadow: 0 2px 18px rgba(0,0,0,0.25);
        }
        .drexel-auth-shell__text {
          margin: 0;
          font-size: 1rem;
          line-height: 1.65;
          color: rgba(255,255,255,0.84);
          max-width: 52ch;
        }
        .drexel-auth-shell__form {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: clamp(32px, 5dvh, 56px) 24px;
        }
        .drexel-auth-shell__form .auth-page {
          min-height: auto !important;
          padding: 0 !important;
          width: 100%;
          max-width: 460px;
        }
        .drexel-auth-shell__form .auth-page::before {
          display: none !important;
        }
        .drexel-auth-shell__form .auth-card {
          width: 100%;
          max-width: 460px;
          margin-top: 0;
          border-radius: 10px;
          border: 1px solid var(--drexel-line, rgba(17,17,17,0.10));
          background: var(--drexel-paper, #ffffff);
          box-shadow: 0 18px 40px rgba(7,41,77,0.12);
        }
        @media (max-width: 900px) {
          .drexel-auth-shell {
            grid-template-columns: 1fr;
          }
          .drexel-auth-shell__brand {
            min-height: 200px;
          }
          .drexel-auth-shell__brand-copy {
            padding: 32px 24px;
          }
        }
      `}</style>
      <SubscribeFooter />
    </div>
  );
}
