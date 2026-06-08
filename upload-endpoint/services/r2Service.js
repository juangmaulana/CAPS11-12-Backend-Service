const { S3Client, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const crypto = require('crypto');
const path = require('path');

const {
    R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY,
    R2_BUCKET_NAME,
    R2_PUBLIC_BASE_URL,
    R2_ENDPOINT
} = process.env;

const missing = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME']
    .filter((k) => !process.env[k] || process.env[k].trim() === '');
if (missing.length > 0) {
    console.warn(`[r2] Missing env vars: ${missing.join(', ')} — upload akan gagal sampai diisi`);
}

const endpoint = R2_ENDPOINT || (R2_ACCOUNT_ID ? `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : undefined);

const client = new S3Client({
    region: 'auto',
    endpoint,
    credentials: {
        accessKeyId: R2_ACCESS_KEY_ID || '',
        secretAccessKey: R2_SECRET_ACCESS_KEY || ''
    }
});

const generateKey = (originalName, prefix = 'uploads') => {
    const ext = path.extname(originalName || '').toLowerCase();
    const id = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
    const safePrefix = prefix.replace(/^\/+|\/+$/g, '');
    return `${safePrefix}/${id}${ext}`;
};

const buildPublicUrl = (key) => {
    if (!key) return null;
    if (!R2_PUBLIC_BASE_URL) return key;
    return `${R2_PUBLIC_BASE_URL.replace(/\/+$/, '')}/${key}`;
};

// Best-effort: ambil key dari URL publik (kalau cocok prefix), else anggap sudah key.
const extractKey = (urlOrKey) => {
    if (!urlOrKey) return null;
    if (R2_PUBLIC_BASE_URL) {
        const base = R2_PUBLIC_BASE_URL.replace(/\/+$/, '');
        if (urlOrKey.startsWith(base + '/')) {
            return urlOrKey.slice(base.length + 1);
        }
    }
    if (/^https?:\/\//i.test(urlOrKey)) return null;
    return urlOrKey;
};

const uploadBuffer = async ({ buffer, originalName, contentType, prefix }) => {
    const key = generateKey(originalName, prefix);
    await client.send(new PutObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: key,
        Body: buffer,
        ContentType: contentType || 'application/octet-stream'
    }));
    return {
        key,
        url: buildPublicUrl(key)
    };
};

const deleteObject = async (keyOrUrl) => {
    const key = extractKey(keyOrUrl);
    if (!key) return;
    try {
        await client.send(new DeleteObjectCommand({
            Bucket: R2_BUCKET_NAME,
            Key: key
        }));
    } catch (err) {
        console.error('[r2] Failed to delete object:', key, err.message);
    }
};

module.exports = { uploadBuffer, deleteObject, extractKey, buildPublicUrl };
