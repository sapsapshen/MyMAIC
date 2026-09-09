/**
 * @hyperframes/producer
 *
 * Generic HTML-to-video rendering engine using Chrome's BeginFrame API.
 * Framework-agnostic: works with GSAP, Lottie, Three.js, CSS animations,
 * or any web content via configurable page contracts and hooks.
 */
// ── Main rendering pipeline ─────────────────────────────────────────────────
export { createRenderJob, executeRenderJob, RenderCancelledError, } from "./services/renderOrchestrator.js";
// ── Frame capture (lower-level) ─────────────────────────────────────────────
export { createCaptureSession, initializeSession, closeCaptureSession, captureFrame, captureFrameToBuffer, getCompositionDuration, getCapturePerfSummary, prepareCaptureSessionForReuse, } from "./services/frameCapture.js";
// ── File server ─────────────────────────────────────────────────────────────
export { createFileServer, } from "./services/fileServer.js";
// ── Video frame injection (Hyperframes-specific hook) ───────────────────────
export { createVideoFrameInjector } from "./services/videoFrameInjector.js";
// ── Configuration ───────────────────────────────────────────────────────────
export { resolveConfig, DEFAULT_CONFIG } from "./config.js";
// ── Logger ──────────────────────────────────────────────────────────────────
export { createConsoleLogger, defaultLogger, } from "./logger.js";
// ── Server ──────────────────────────────────────────────────────────────────
export { createRenderHandlers, createProducerApp, startServer, } from "./server.js";
// ── Utilities ───────────────────────────────────────────────────────────────
export { quantizeTimeToFrame } from "./utils/parityContract.js";
export { resolveRenderPaths } from "./utils/paths.js";
export { prepareHyperframeLintBody, runHyperframeLint, } from "./services/hyperframeLint.js";
