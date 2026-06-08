/**
 * Centralized error response helper.
 * Production-safe: never leaks stack traces, internal URLs, or framework messages to clients.
 * In development, includes err.message for debugging.
 */
function sendError(res, statusCode, publicMessage, err) {
    const isDev = process.env.NODE_ENV !== 'production';
    const body = {
        status: 'error',
        message: publicMessage
    };
    if (isDev && err) {
        body.error = err.message || String(err);
    }
    return res.status(statusCode).json(body);
}

module.exports = { sendError };
