import { trackEvent } from "./client.js";
export function trackCommand(command) {
    trackEvent("cli_command", { command });
}
export function trackRenderComplete(props) {
    trackEvent("render_complete", {
        duration_ms: props.durationMs,
        fps: props.fps,
        quality: props.quality,
        workers: props.workers,
        docker: props.docker,
        gpu: props.gpu,
        composition_duration_ms: props.compositionDurationMs,
        composition_width: props.compositionWidth,
        composition_height: props.compositionHeight,
        total_frames: props.totalFrames,
        speed_ratio: props.speedRatio,
        capture_avg_ms: props.captureAvgMs,
        capture_peak_ms: props.capturePeakMs,
        peak_memory_mb: props.peakMemoryMb,
        memory_free_mb: props.memoryFreeMb,
    });
}
export function trackRenderError(props) {
    trackEvent("render_error", {
        fps: props.fps,
        quality: props.quality,
        docker: props.docker,
        workers: props.workers,
        gpu: props.gpu,
        failed_stage: props.failedStage,
        error_message: props.errorMessage,
        elapsed_ms: props.elapsedMs,
        peak_memory_mb: props.peakMemoryMb,
        memory_free_mb: props.memoryFreeMb,
    });
}
export function trackInitTemplate(templateId) {
    trackEvent("init_template", { template: templateId });
}
export function trackBrowserInstall() {
    trackEvent("browser_install", {});
}
