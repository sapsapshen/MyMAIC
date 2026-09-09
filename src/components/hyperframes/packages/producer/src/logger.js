/**
 * Pluggable Producer Logger
 *
 * Lightweight pluggable logger with zero dependencies.
 * Default implementation writes to console with level filtering.
 *
 * Users can provide their own logger (e.g. Winston, Pino) by
 * implementing the ProducerLogger interface.
 */
const LOG_LEVEL_PRIORITY = {
    error: 0,
    warn: 1,
    info: 2,
    debug: 3,
};
/**
 * Create a console-based logger with level filtering.
 *
 * Messages at or below the configured level are printed;
 * everything else is silently dropped.
 */
export function createConsoleLogger(level = "info") {
    const threshold = LOG_LEVEL_PRIORITY[level];
    const shouldLog = (msgLevel) => LOG_LEVEL_PRIORITY[msgLevel] <= threshold;
    const formatMeta = (meta) => meta ? ` ${JSON.stringify(meta)}` : "";
    return {
        error(message, meta) {
            if (shouldLog("error")) {
                console.error(`[ERROR] ${message}${formatMeta(meta)}`);
            }
        },
        warn(message, meta) {
            if (shouldLog("warn")) {
                console.warn(`[WARN] ${message}${formatMeta(meta)}`);
            }
        },
        info(message, meta) {
            if (shouldLog("info")) {
                console.log(`[INFO] ${message}${formatMeta(meta)}`);
            }
        },
        debug(message, meta) {
            if (shouldLog("debug")) {
                console.log(`[DEBUG] ${message}${formatMeta(meta)}`);
            }
        },
    };
}
/** Default logger singleton (level: "info"). */
export const defaultLogger = createConsoleLogger("info");
