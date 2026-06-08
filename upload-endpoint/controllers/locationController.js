const pool = require('../config/db');
const { validateGeolocation } = require('../utils/validators');

// Backwards-compatible alias kept so call sites don't break
const validateCoordinates = (latitude, longitude) => validateGeolocation(latitude, longitude);

/**
 * Hitung jarak antara dua koordinat menggunakan Haversine formula
 */
const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371; // Radius bumi dalam kilometer
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;
    return distance;
};

/**
 * Builder: kalau `species` di-set, kembalikan WHERE-fragment EXISTS untuk filter
 * image berdasarkan match common_name / scientific_name / species di tabel plants
 * (lewat identifications.plant_id). Param di-push ke `paramsRef`, nilai param
 * placeholder otomatis menyesuaikan posisi terakhir.
 *
 * Cara pakai:
 *   const params = [a, b];
 *   const speciesFilter = buildSpeciesFilter(species, params); // params bisa nambah 1 entry
 *   const query = `... WHERE ... ${speciesFilter}`;
 *
 * Catatan: query SELECT yang memakai filter ini WAJIB pakai alias `img` untuk tabel images
 * (mis. `FROM images img`) — supaya subquery EXISTS bisa referensi `img.id`.
 */
const buildSpeciesFilter = (species, paramsRef) => {
    if (!species || species.trim() === '') return '';
    paramsRef.push(`%${species.trim()}%`);
    const idx = paramsRef.length;
    return `
        AND EXISTS (
            SELECT 1
            FROM identifications ident
            JOIN plants p ON ident.plant_id = p.id
            WHERE ident.image_id = img.id
              AND (
                  p.species ILIKE $${idx}
                  OR p.scientific_name ILIKE $${idx}
                  OR p.common_name ILIKE $${idx}
              )
        )
    `;
};

/**
 * GET /api/locations
 * Ambil semua lokasi unik dari images.
 * @query {number} limit - default 20, max 100
 * @query {number} page - default 1
 * @query {string} species - [Optional] Filter lokasi yg punya image dengan plant match
 *   (ILIKE pada common_name / scientific_name / species).
 */
exports.getLocations = async (req, res) => {
    try {
        let limit = parseInt(req.query.limit) || 20;
        let page = parseInt(req.query.page) || 1;
        const species = req.query.species || '';

        if (limit < 1 || limit > 100) {
            limit = 20;
        }

        if (page < 1) {
            page = 1;
        }

        const offset = (page - 1) * limit;

        // Bangun filter dinamis — params di-push dulu sebelum LIMIT/OFFSET.
        const params = [];
        const speciesFilter = buildSpeciesFilter(species, params);

        const query = `
            SELECT DISTINCT ON (img.latitude, img.longitude)
                   img.latitude, img.longitude,
                   COUNT(*) OVER (PARTITION BY img.latitude, img.longitude) as image_count
            FROM images img
            WHERE img.latitude IS NOT NULL AND img.longitude IS NOT NULL
              ${speciesFilter}
            ORDER BY img.latitude, img.longitude
            LIMIT $${params.length + 1} OFFSET $${params.length + 2}
        `;

        const countQuery = `
            SELECT COUNT(*) FROM (
                SELECT DISTINCT img.latitude, img.longitude
                FROM images img
                WHERE img.latitude IS NOT NULL AND img.longitude IS NOT NULL
                  ${speciesFilter}
            ) as distinct_locations
        `;

        // countQuery pakai SAMA params (tanpa LIMIT/OFFSET) — slice supaya tidak ikut ke main query
        const countParams = params.slice();
        const countResult = await pool.query(countQuery, countParams);
        const total = parseInt(countResult.rows[0].count, 10);

        const result = await pool.query(query, [...params, limit, offset]);

        res.json({
            status: 'success',
            data: result.rows,
            pagination: {
                page,
                limit,
                total,
                total_pages: Math.ceil(total / limit)
            },
            filter: species ? { species } : null
        });
    } catch (err) {
        console.error('Get locations error:', err);
        res.status(500).json({
            status: 'error',
            message: 'Gagal mengambil data lokasi',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

/**
 * GET /api/locations/details
 * Ambil semua gambar di koordinat spesifik.
 * @query {number} latitude (required)
 * @query {number} longitude (required)
 * @query {string} species - [Optional] Filter image yg punya plant match.
 */
exports.getLocationDetails = async (req, res) => {
    try {
        const { latitude, longitude } = req.query;
        const species = req.query.species || '';

        if (!latitude || !longitude) {
            return res.status(400).json({
                status: 'error',
                message: 'Latitude dan longitude harus disediakan'
            });
        }

        const validation = validateCoordinates(latitude, longitude);
        if (!validation.valid) {
            return res.status(400).json({
                status: 'error',
                message: validation.error
            });
        }

        const params = [validation.latitude, validation.longitude];
        const speciesFilter = buildSpeciesFilter(species, params);

        const query = `
            SELECT img.id, img.file_name, img.file_size, img.file_path,
                   img.latitude, img.longitude, img.uploaded_at
            FROM images img
            WHERE img.latitude = $1 AND img.longitude = $2
              ${speciesFilter}
            ORDER BY img.uploaded_at DESC
        `;

        const result = await pool.query(query, params);

        if (result.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: species
                    ? `Tidak ada gambar species "${species}" di lokasi tersebut`
                    : 'Tidak ada gambar di lokasi tersebut'
            });
        }

        res.json({
            status: 'success',
            location: {
                latitude: validation.latitude,
                longitude: validation.longitude
            },
            images: result.rows,
            total_images: result.rows.length,
            filter: species ? { species } : null
        });
    } catch (err) {
        console.error('Get location details error:', err);
        res.status(500).json({
            status: 'error',
            message: 'Gagal mengambil detail lokasi',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

/**
 * GET /api/locations/nearby
 * Cari gambar dalam radius tertentu dari koordinat (Haversine).
 * @query {number} latitude (required)
 * @query {number} longitude (required)
 * @query {number} radius (default 5 km, max 100)
 * @query {string} species - [Optional] Filter image yg punya plant match.
 */
exports.getImagesNearby = async (req, res) => {
    try {
        const { latitude, longitude, radius } = req.query;
        const species = req.query.species || '';

        if (!latitude || !longitude) {
            return res.status(400).json({
                status: 'error',
                message: 'Latitude dan longitude harus disediakan'
            });
        }

        const validation = validateCoordinates(latitude, longitude);
        if (!validation.valid) {
            return res.status(400).json({
                status: 'error',
                message: validation.error
            });
        }

        let searchRadius = parseFloat(radius) || 5;
        if (searchRadius < 0.1 || searchRadius > 100) {
            searchRadius = 5;
        }

        // Bounding-box pre-filter di Postgres — drastis kurangi rows yang harus difilter di JS.
        const latDelta = searchRadius / 111.32;
        const cosLat = Math.cos(validation.latitude * Math.PI / 180);
        const lonDelta = cosLat === 0 ? 360 : searchRadius / (111.32 * Math.abs(cosLat));

        const minLat = validation.latitude - latDelta;
        const maxLat = validation.latitude + latDelta;
        const minLon = validation.longitude - lonDelta;
        const maxLon = validation.longitude + lonDelta;

        const params = [minLat, maxLat, minLon, maxLon];
        const speciesFilter = buildSpeciesFilter(species, params);

        const query = `
            SELECT img.id, img.file_name, img.file_size, img.file_path,
                   img.latitude, img.longitude, img.uploaded_at
            FROM images img
            WHERE img.latitude IS NOT NULL AND img.longitude IS NOT NULL
              AND img.latitude BETWEEN $1 AND $2
              AND img.longitude BETWEEN $3 AND $4
              ${speciesFilter}
        `;

        const result = await pool.query(query, params);
        const nearbyImages = [];

        result.rows.forEach(image => {
            const distance = calculateDistance(
                validation.latitude,
                validation.longitude,
                parseFloat(image.latitude),
                parseFloat(image.longitude)
            );

            if (distance <= searchRadius) {
                nearbyImages.push({
                    ...image,
                    distance: parseFloat(distance.toFixed(2))
                });
            }
        });

        nearbyImages.sort((a, b) => a.distance - b.distance);

        res.json({
            status: 'success',
            center: {
                latitude: validation.latitude,
                longitude: validation.longitude
            },
            search_radius_km: searchRadius,
            images: nearbyImages,
            total_images: nearbyImages.length,
            filter: species ? { species } : null
        });
    } catch (err) {
        console.error('Get nearby images error:', err);
        res.status(500).json({
            status: 'error',
            message: 'Gagal mengambil gambar terdekat',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

exports.getLocationStats = async (req, res) => {
    try {
        const query = `
            SELECT
                COUNT(DISTINCT (latitude, longitude)) as total_locations,
                COUNT(id) as total_images,
                MIN(latitude) as min_latitude,
                MAX(latitude) as max_latitude,
                MIN(longitude) as min_longitude,
                MAX(longitude) as max_longitude,
                AVG(latitude)::numeric(10,8) as avg_latitude,
                AVG(longitude)::numeric(11,8) as avg_longitude
            FROM images
            WHERE latitude IS NOT NULL AND longitude IS NOT NULL
        `;

        const result = await pool.query(query);

        res.json({
            status: 'success',
            data: result.rows[0]
        });
    } catch (err) {
        console.error('Get location stats error:', err);
        res.status(500).json({
            status: 'error',
            message: 'Gagal mengambil statistik lokasi',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};
