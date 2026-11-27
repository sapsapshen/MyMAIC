import { Suspense } from 'react';
import { AuthForm } from './AuthForm';
import { AmbientImageCarousel } from '@/components/ambient-image-carousel';
import { SubscribeFooter } from '@/components/subscribe-footer';
import { UdsAuthBrandCopy } from './UdsAuthBrandCopy';

const AUTH_CAROUSEL = [
  { src: '/images/campus/Mansueto Reading Room.jpg', alt: 'University library reading room' },
  { src: '/images/campus/20161004_campus_3773.jpg', alt: 'University campus walkway' },
  { src: '/images/campus/chicago-usa-april-scenic-view-university-campus-featuring-gothic-architecture-pathways-trees-line-grassy-area-385212043.webp', alt: 'Gothic university campus' },
  { src: '/images/campus/images.jpg', alt: 'Campus academic atmosphere' },
];

export default function AuthPage() {
  return (
    <div className="uds-auth-shell">
      <div className="uds-auth-shell__brand" aria-hidden="true">
        <AmbientImageCarousel images={AUTH_CAROUSEL} asBackground overlay="scrim" />
        <div className="uds-auth-shell__brand-shade" />
        <div className="uds-auth-shell__brand-copy drx-reveal drx-d2">
          <UdsAuthBrandCopy />
        </div>
      </div>
      <div className="uds-auth-shell__form drx-fade drx-d3">
        <Suspense>
          <AuthForm />
        </Suspense>
      </div>
      <style>{`
        html[data-theme] .uds-auth-shell {
          display: grid;
          grid-template-columns: minmax(0, 0.9fr) minmax(440px, 0.82fr);
          column-gap: clamp(16px, 2vw, 32px);
          min-height: calc(100dvh - 64px);
          max-width: min(1480px, calc(100vw - 24px));
          margin: 0 auto;
          padding-left: clamp(44px, 5vw, 96px);
          padding-right: clamp(18px, 2vw, 36px);
          box-sizing: border-box;
          background: var(--uds-bg, var(--color-bg-elevated, #ffffff));
        }
        html[data-theme] .uds-auth-shell .uds-auth-shell__brand {
          position: relative;
          overflow: hidden;
          isolation: isolate;
          min-height: 320px;
          width: auto !important;
          max-width: none !important;
          margin: 0 !important;
          display: flex;
          align-items: stretch;
          justify-content: flex-end;
        }
        html[data-theme] .uds-auth-shell .uds-auth-shell__brand-shade {
          position: absolute !important;
          inset: 0 !important;
          z-index: 1 !important;
          pointer-events: none !important;
          background: linear-gradient(to top, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.38) 48%, rgba(0,0,0,0.06) 100%) !important;
        }
        html[data-theme] .uds-auth-shell .uds-auth-shell__brand-copy {
          position: relative;
          z-index: 2;
          display: flex;
          flex-direction: column;
          justify-content: flex-end;
          gap: 14px;
          width: min(100%, 460px);
          margin-left: auto;
          margin-right: 0;
          padding: clamp(36px, 5dvh, 56px) clamp(12px, 1.4vw, 20px) clamp(36px, 5dvh, 56px) clamp(28px, 3vw, 52px);
          color: #fff;
        }
        html[data-theme] .uds-auth-shell__brand-copy h2 {
          margin: 0;
          font-family: var(--uds-font-display, -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Helvetica Neue", Arial, sans-serif);
          font-size: clamp(1.8rem, 3.5vw, 2.6rem);
          font-weight: 700;
          line-height: 1.1;
          letter-spacing: -0.02em;
          text-shadow: 0 2px 18px rgba(0,0,0,0.25);
        }
        html[data-theme] .uds-auth-shell__brand-copy p {
          margin: 0;
          font-size: 1rem;
          line-height: 1.65;
          color: rgba(255,255,255,0.92);
          -webkit-text-fill-color: rgba(255,255,255,0.92);
          max-width: 52ch;
        }
        html[data-theme] .uds-auth-shell .uds-auth-shell__form {
          display: flex;
          align-items: center;
          justify-content: flex-start;
          padding: clamp(32px, 5dvh, 56px) clamp(20px, 2vw, 32px) clamp(32px, 5dvh, 56px) clamp(12px, 1.2vw, 22px);
        }
        html[data-theme] .uds-auth-shell .uds-auth-shell__form .auth-page {
          min-height: auto !important;
          padding: 0 !important;
          width: 100%;
          max-width: 460px;
        }
        html[data-theme] .uds-auth-shell .uds-auth-shell__form .auth-page::before {
          display: none !important;
        }
        html[data-theme] .uds-auth-shell .uds-auth-shell__form .auth-card {
          width: 100%;
          max-width: 460px;
          margin-top: 0;
          border-radius: var(--uds-radius-md, var(--r-panel, 20px));
          border: 1px solid var(--uds-border, var(--color-line, rgba(0, 0, 0, 0.12)));
          background: var(--uds-surface, var(--color-surface, #ffffff));
          box-shadow: var(--uds-shadow-lg, var(--sh-2, none));
        }
        @media (max-width: 900px) {
          html[data-theme] .uds-auth-shell {
            grid-template-columns: 1fr;
            max-width: none;
            padding-left: 0;
            padding-right: 0;
          }
          html[data-theme] .uds-auth-shell .uds-auth-shell__brand {
            min-height: 200px;
          }
          html[data-theme] .uds-auth-shell .uds-auth-shell__brand-copy {
            padding: 32px 24px;
          }
        }
      `}</style>
      <SubscribeFooter />
    </div>
  );
}
