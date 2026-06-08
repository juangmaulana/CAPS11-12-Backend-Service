require('dotenv').config();

const REQUIRED = [
    'DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD',
    'JWT_SECRET'
];

function assertEnv() {
    const missing = REQUIRED.filter((key) => !process.env[key] || process.env[key].trim() === '');
    if (missing.length > 0) {
        console.error(`[env] Missing required env vars: ${missing.join(', ')}`);
        process.exit(1);
    }

    if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) {
        console.error('[env] JWT_SECRET must be at least 32 characters');
        process.exit(1);
    }

    if (process.env.NODE_ENV === 'production' && process.env.JWT_SECRET === 'your_secret_key_here_min_32_chars') {
        console.error('[env] JWT_SECRET is still the example value — refusing to start in production');
        process.exit(1);
    }
}

module.exports = { assertEnv };
