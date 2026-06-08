const pool = require('../config/db');
const { validateGeolocation } = require('../utils/validators');
const r2 = require('../services/r2Service');

/**
 * Upload image dengan geolocation dan elevation — disimpan ke Cloudflare R2
 * @body {number} latitude - Latitude koordinat GPS
 * @body {number} longitude - Longitude koordinat GPS
 * @body {number} elevation - [Optional] Elevation dalam meter
 */
exports.uploadImage = async (req, res) => {
    let uploadedKey = null;

    try {
        if (!req.file) {
            return res.status(400).json({
                status: 'error',
                message: 'Tidak ada file yang diupload'
            });
        }

        const { latitude, longitude, elevation } = req.body;

        const geoValidation = validateGeolocation(latitude, longitude, elevation);
        if (!geoValidation.valid) {
            return res.status(400).json({
                status: 'error',
                message: geoValidation.error
            });
        }

        // Upload buffer ke R2
        const { originalname, mimetype, size, buffer } = req.file;
        const uploaded = await r2.uploadBuffer({
            buffer,
            originalName: originalname,
            contentType: mimetype,
            prefix: 'images'
        });
        uploadedKey = uploaded.key;

        // Simpan public URL ke kolom image_path (sebelumnya berisi path lokal)
        const query = `
            INSERT INTO images (file_name, file_size, image_path, latitude, longitude, elevation)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING id, uploaded_at, latitude, longitude, elevation
        `;
        const values = [
            uploaded.key.split('/').pop(),
            size,
            uploaded.url,
            geoValidation.latitude,
            geoValidation.longitude,
            geoValidation.elevation
        ];
        const result = await pool.query(query, values);

        res.status(201).json({
            status: 'success',
            message: 'Gambar berhasil diupload ke R2 dengan lokasi dan elevation',
            data: {
                image_id: result.rows[0].id,
                filename: values[0],
                file_size: size,
                path: uploaded.url,
                r2_key: uploaded.key,
                latitude: result.rows[0].latitude,
                longitude: result.rows[0].longitude,
                elevation: result.rows[0].elevation,
                uploaded_at: result.rows[0].uploaded_at
            }
        });
    } catch (err) {
        console.error('Upload error:', err);
        // Rollback: hapus object di R2 kalau DB gagal
        if (uploadedKey) {
            await r2.deleteObject(uploadedKey);
        }
        res.status(500).json({
            status: 'error',
            message: 'Gagal menyimpan data gambar',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

/**
 * Upload file ke Cloudflare R2 dan langsung kembalikan path/URL publiknya.
 * Tidak menyimpan apa pun ke database — murni storage upload.
 * @body {string} prefix - [Optional] Folder/prefix di bucket (default: 'uploads')
 * @file image - File gambar (field name: 'image')
 */
exports.uploadToR2 = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                status: 'error',
                message: 'Tidak ada file yang diupload'
            });
        }

        const { originalname, mimetype, size, buffer } = req.file;

        // Prefix opsional dari body; default 'uploads'. Sanitasi: hanya huruf/angka/-/_/slash.
        const rawPrefix = (req.body && req.body.prefix) || 'uploads';
        const prefix = String(rawPrefix).replace(/[^a-zA-Z0-9_\-/]/g, '').replace(/^\/+|\/+$/g, '') || 'uploads';

        const uploaded = await r2.uploadBuffer({
            buffer,
            originalName: originalname,
            contentType: mimetype,
            prefix
        });

        res.status(201).json({
            status: 'success',
            message: 'File berhasil diupload ke R2',
            data: {
                path: uploaded.url,
                url: uploaded.url,
                r2_key: uploaded.key,
                filename: uploaded.key.split('/').pop(),
                file_size: size,
                content_type: mimetype
            }
        });
    } catch (err) {
        console.error('Upload to R2 error:', err);
        res.status(500).json({
            status: 'error',
            message: 'Gagal mengupload file ke R2',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

/**
 * Hapus file dari Cloudflare R2 berdasarkan key atau URL publiknya.
 * Tidak menyentuh database — murni storage delete.
 * @body {string} key - R2 key (mis. 'uploads/123-abc.jpg') ATAU URL publik penuh.
 *   Boleh juga dikirim via query string: ?key=...
 */
exports.removeFromR2 = async (req, res) => {
    try {
        const keyOrUrl = (req.body && req.body.key) || req.query.key;

        if (!keyOrUrl || String(keyOrUrl).trim() === '') {
            return res.status(400).json({
                status: 'error',
                message: 'Field "key" (R2 key atau URL publik) wajib disediakan'
            });
        }

        // Normalisasi: terima URL publik penuh maupun key mentah.
        const key = r2.extractKey(keyOrUrl);
        if (!key) {
            return res.status(400).json({
                status: 'error',
                message: 'Key/URL tidak valid — kirim R2 key atau URL publik R2 yang benar'
            });
        }

        await r2.deleteObject(key);

        res.json({
            status: 'success',
            message: 'File berhasil dihapus dari R2',
            data: { r2_key: key }
        });
    } catch (err) {
        console.error('Remove from R2 error:', err);
        res.status(500).json({
            status: 'error',
            message: 'Gagal menghapus file dari R2',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

/**
 * GET statistik images
 */
exports.getImageStats = async (req, res) => {
    try {
        const query = `
            SELECT
                COUNT(*) AS total_reports,
                COUNT(DISTINCT (latitude, longitude)) FILTER (WHERE latitude IS NOT NULL AND longitude IS NOT NULL) AS affected_locations
            FROM images
        `;
        const result = await pool.query(query);
        const stats = result.rows[0] || { total_reports: 0, affected_locations: 0 };

        res.json({
            status: 'success',
            data: {
                total_reports: parseInt(stats.total_reports, 10),
                affected_locations: parseInt(stats.affected_locations, 10)
            }
        });
    } catch (err) {
        console.error('Get image stats error:', err);
        res.status(500).json({
            status: 'error',
            message: 'Gagal mengambil statistik gambar',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

/**
 * GET image berdasarkan ID
 */
exports.getImageById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!id || isNaN(id)) {
            return res.status(400).json({
                status: 'error',
                message: 'Image ID tidak valid'
            });
        }

        const query = `
            SELECT id, file_name, file_size, image_path, latitude, longitude, uploaded_at
            FROM images
            WHERE id = $1
        `;
        const result = await pool.query(query, [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Gambar tidak ditemukan'
            });
        }

        res.json({
            status: 'success',
            data: result.rows[0]
        });
    } catch (err) {
        console.error('Get image by ID error:', err);
        res.status(500).json({
            status: 'error',
            message: 'Gagal mengambil data gambar',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};
