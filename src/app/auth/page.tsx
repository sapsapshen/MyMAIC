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
        .uds-auth-shell {
          display: grid;
          grid-template-columns: 1.1fr 0.9fr;
          min-height: calc(100dvh - 64px);
          background: var(--uds-bg, #ffffff);
        }
        .uds-auth-shell__brand {
          position: relative;
          overflow: hidden;
          isolation: isolate;
          min-height: 320px;
        }
        .uds-auth-shell__brand-copy {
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
        .uds-auth-shell__brand-copy h2 {
          margin: 0;
          font-family: var(--uds-font-display, "Montserrat", sans-serif);
          font-size: clamp(1.8rem, 3.5vw, 2.6rem);
          font-weight: 800;
          line-height: 1.1;
          letter-spacing: -0.02em;
          text-shadow: 0 2px 18px rgba(0,0,0,0.25);
        }
        .uds-auth-shell__brand-copy p {
          margin: 0;
          font-size: 1rem;
          line-height: 1.65;
          color: rgba(255,255,255,0.88);
          max-width: 52ch;
        }
        .uds-auth-shell__form {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: clamp(32px, 5dvh, 56px) 24px;
        }
        .uds-auth-shell__form .auth-page {
          min-height: auto !important;
          padding: 0 !important;
          width: 100%;
          max-width: 460px;
        }
        .uds-auth-shell__form .auth-page::before {
          display: none !important;
        }
        .uds-auth-shell__form .auth-card {
          width: 100%;
          max-width: 460px;
          margin-top: 0;
          border-radius: var(--uds-radius-md, 10px);
          border: 1px solid var(--uds-border, rgba(17,17,17,0.10));
          background: var(--uds-surface, #ffffff);
          box-shadow: var(--uds-shadow-lg, 0 18px 40px rgba(7,41,77,0.12));
        }
        @media (max-width: 900px) {
          .uds-auth-shell {
            grid-template-columns: 1fr;
          }
          .uds-auth-shell__brand {
            min-height: 200px;
          }
          .uds-auth-shell__brand-copy {
            padding: 32px 24px;
          }
        }
      `}</style>
      <SubscribeFooter />
    </div>
  );
}
