const pool = require('../config/db');
const r2 = require('../services/r2Service');
const { sendNewSpeciesEmail } = require('../services/emailService');

// Spec field plants utk validasi. Single source of truth — dipakai create & update.
// "order" adalah SQL reserved word -> harus diquote di query (lihat quoteCol()).
// Schema: semua kolom NOT NULL (kecuali is_detectable yg default FALSE).
const PLANT_FIELD_SPEC = {
    scientific_name:        { type: 'string', maxLen: 100,  required: true },
    common_name:            { type: 'string', maxLen: 100,  required: true },
    kingdom:                { type: 'string', maxLen: 1000, required: true },
    phylum:                 { type: 'string', maxLen: 100,  required: true },
    class:                  { type: 'string', maxLen: 100,  required: true },
    order:                  { type: 'string', maxLen: 100,  required: true },
    family:                 { type: 'string', maxLen: 100,  required: true },
    genus:                  { type: 'string', maxLen: 100,  required: true },
    species:                { type: 'string', maxLen: 1000, required: true },
    botanical_description:  { type: 'string', maxLen: 1000, required: true },
    ecological_information: { type: 'string', maxLen: 1000, required: true },
    enviromental_impact:    { type: 'string', maxLen: 1000, required: true },
    source_reference:       { type: 'string', maxLen: 1000, required: true },
    image_reference:        { type: 'string', maxLen: 1000, required: true },
    is_detectable:          { type: 'boolean',              required: false }
};

// Coerce string-y boolean dari form-data ("true"/"false") ke boolean asli.
// form-data tidak punya tipe boolean — semua string. JSON body sudah boolean.
const coerceBool = (v) => {
    if (typeof v === 'boolean') return v;
    if (v === 'true') return true;
    if (v === 'false') return false;
    return v; // biarkan supaya validator nangkep tipe yg tidak valid
};

// Bungkus nama kolom dgn quote kalau reserved word di PostgreSQL.
const quoteCol = (col) => (col === 'order' ? '"order"' : col);

// Validasi 1 field sesuai spec. Mengembalikan array error (kosong = OK).
const validateField = (name, value, spec) => {
    const errs = [];
    if (spec.type === 'string') {
        if (typeof value !== 'string' || value.trim() === '') {
            errs.push(`${name} harus berupa string non-kosong`);
        } else if (spec.maxLen && value.length > spec.maxLen) {
            errs.push(`${name} maksimal ${spec.maxLen} karakter`);
        }
    } else if (spec.type === 'boolean') {
        if (typeof value !== 'boolean') {
            errs.push(`${name} harus boolean (true/false)`);
        }
    }
    return errs;
};

// Validasi semua field — required wajib ada, optional divalidasi kalau dikirim.
const validatePlantInput = (plant = {}) => {
    const errors = [];
    for (const [name, spec] of Object.entries(PLANT_FIELD_SPEC)) {
        const value = plant[name];
        if (value === undefined || value === null || value === '') {
            if (spec.required) errors.push(`${name} wajib disediakan`);
            continue;
        }
        errors.push(...validateField(name, value, spec));
    }
    return { valid: errors.length === 0, errors };
};

// Partial validation untuk PUT — semua field optional, hanya divalidasi kalau dikirim.
const validatePartialPlantInput = (plant = {}) => {
    const errors = [];
    for (const [name, spec] of Object.entries(PLANT_FIELD_SPEC)) {
        const value = plant[name];
        if (value === undefined) continue;
        errors.push(...validateField(name, value, spec));
    }
    return { valid: errors.length === 0, errors };
};

/**
 * Best-effort: email semua admin saat RANGER menambahkan spesies baru.
 * Dipanggil tanpa await dari createPlant (lihat catatan di sana) — semua error
 * di-log, tidak di-throw, supaya tidak pernah mengganggu flow create.
 * @param {object} plant - baris plant hasil INSERT (RETURNING *)
 * @param {number|string} rangerId - req.userId (dari JWT)
 */
const notifyAdminsNewSpecies = async (plant, rangerId) => {
    // Identitas ranger untuk isi email (id dari JWT)
    const rangerRes = await pool.query('SELECT name, email FROM users WHERE id = $1', [Number(rangerId)]);
    const rangerName = rangerRes.rows[0]?.name || `User #${rangerId}`;
    const rangerEmail = rangerRes.rows[0]?.email || '-';

    // Semua admin yang harus dapat notifikasi
    const adminRes = await pool.query(
        `SELECT u.email, u.name
         FROM users u
         JOIN roles r ON u.role_id = r.id
         WHERE r.name = 'admin'`
    );
    if (adminRes.rows.length === 0) {
        console.warn('Notify admins (new species): tidak ada admin untuk dikirimi email');
        return;
    }

    // Kirim ke tiap admin — sendNewSpeciesEmail sudah menangkap error sendiri.
    await Promise.all(
        adminRes.rows.map((admin) =>
            sendNewSpeciesEmail(admin.email, { rangerName, rangerEmail, rangerId, plant })
        )
    );
};

/**
 * GET semua tanaman
 * @query {number} limit - Jumlah data per halaman (default: 10)
 * @query {number} page - Halaman yang diinginkan (default: 1)
 * @query {string} search - Cari berdasarkan nama umum atau nama ilmiah
 */
exports.getPlants = async (req, res) => {
    try {
        // Validasi dan set default pagination
        let limit = parseInt(req.query.limit) || 10;
        let page = parseInt(req.query.page) || 1;
        const search = req.query.search || '';

        // Validasi limit (max 100)
        if (limit < 1 || limit > 100) {
            limit = 10;
        }

        // Validasi page
        if (page < 1) {
            page = 1;
        }

        const offset = (page - 1) * limit;

        let query = `
            SELECT id, scientific_name, common_name,
                   kingdom, phylum, class, "order", family, genus, species,
                   botanical_description, ecological_information, enviromental_impact,
                   source_reference, image_path, image_reference,
                   is_detectable, uploaded_by,
                   created_at, updated_at
            FROM plants
        `;
        let countQuery = 'SELECT COUNT(*) FROM plants';
        let params = [];

        // Jika ada search query
        if (search && search.trim() !== '') {
            const searchTerm = `%${search.trim()}%`;
            const whereClause = ` WHERE common_name ILIKE $1 OR scientific_name ILIKE $1`;
            query += whereClause;
            countQuery += whereClause;
            params.push(searchTerm);
        }

        // Run count query before pushing limit/offset (countQuery uses only the search param)
        const countParams = params.slice();
        const countResult = await pool.query(countQuery, countParams);
        const total = parseInt(countResult.rows[0].count, 10);

        query += ` ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
        params.push(limit, offset);

        const result = await pool.query(query, params);

        res.json({
            status: 'success',
            data: result.rows,
            pagination: {
                page,
                limit,
                total,
                total_pages: Math.ceil(total / limit)
            }
        });
    } catch (err) {
        console.error('Get plants error:', err);
        res.status(500).json({
            status: 'error',
            message: 'Gagal mengambil data tanaman',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

/**
 * GET tanaman berdasarkan ID
 */
exports.getPlantById = async (req, res) => {
    try {
        const { id } = req.params;

        // Validasi ID
        if (!id || isNaN(id)) {
            return res.status(400).json({
                status: 'error',
                message: 'Plant ID tidak valid'
            });
        }

        const query = `
            SELECT id, scientific_name, common_name,
                   kingdom, phylum, class, "order", family, genus, species,
                   botanical_description, ecological_information, enviromental_impact,
                   source_reference, image_path, image_reference,
                   is_detectable, uploaded_by,
                   created_at, updated_at
            FROM plants
            WHERE id = $1
        `;
        const result = await pool.query(query, [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Tanaman tidak ditemukan'
            });
        }

        res.json({
            status: 'success',
            data: result.rows[0]
        });
    } catch (err) {
        console.error('Get plant by ID error:', err);
        res.status(500).json({
            status: 'error',
            message: 'Gagal mengambil data tanaman',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

/**
 * CREATE tanaman baru dengan reference image (Admin only)
 */
exports.createPlant = async (req, res) => {
    let uploadedKey = null;
    try {
        // Auth & role enforcement now handled by middleware (verifyToken + checkRole)
        const body = req.body || {};

        // Coerce is_detectable dari string ("true"/"false") form-data ke boolean asli
        if (body.is_detectable !== undefined) {
            body.is_detectable = coerceBool(body.is_detectable);
        }

        // Validasi input (required + optional sesuai PLANT_FIELD_SPEC)
        const validation = validatePlantInput(body);
        if (!validation.valid) {
            return res.status(400).json({
                status: 'error',
                message: 'Validasi input gagal',
                errors: validation.errors
            });
        }

        // Handle reference image — wajib (image_path NOT NULL di DB)
        if (!req.file) {
            return res.status(400).json({
                status: 'error',
                message: 'Field "reference_image" (file gambar) wajib disediakan'
            });
        }
        const uploaded = await r2.uploadBuffer({
            buffer: req.file.buffer,
            originalName: req.file.originalname,
            contentType: req.file.mimetype,
            prefix: 'plants'
        });
        uploadedKey = uploaded.key;
        const imagePath = uploaded.url;

        // Build INSERT dinamis: hanya kolom yg dikirim di-include (selain meta wajib).
        // Trim string, biarkan boolean as-is.
        const columns = [];
        const placeholders = [];
        const values = [];
        let i = 1;
        for (const [name, spec] of Object.entries(PLANT_FIELD_SPEC)) {
            const value = body[name];
            if (value === undefined || value === null || value === '') {
                continue; // sudah ditangkap validator (untuk required)
            }
            columns.push(quoteCol(name));
            placeholders.push(`$${i++}`);
            values.push(spec.type === 'string' ? value.trim() : value);
        }
        // Meta: image_path dari R2
        columns.push('image_path');
        placeholders.push(`$${i++}`);
        values.push(imagePath);
        // Meta: uploaded_by — user yang membuat plant ini (dari JWT, via verifyToken)
        columns.push('uploaded_by');
        placeholders.push(`$${i++}`);
        values.push(Number(req.userId));

        const query = `
            INSERT INTO plants (${columns.join(', ')})
            VALUES (${placeholders.join(', ')})
            RETURNING *
        `;
        const result = await pool.query(query, values);
        const createdPlant = result.rows[0];

        res.status(201).json({
            status: 'success',
            message: 'Tanaman berhasil ditambahkan',
            data: createdPlant
        });

        // Notifikasi (best-effort, non-blocking): email semua admin HANYA kalau yang
        // menambah spesies adalah RANGER. Admin yang menambah → tidak perlu email.
        // Sengaja TIDAK di-await & dibungkus catch supaya kegagalan/latency email
        // tidak pernah mempengaruhi response create yang sudah terkirim di atas.
        if (req.userRole === 'ranger') {
            notifyAdminsNewSpecies(createdPlant, req.userId).catch((e) =>
                console.error('Notify admins (new species) failed:', e.message)
            );
        }
    } catch (err) {
        console.error('Create plant error:', err);
        // Rollback: hapus reference image dari R2 kalau DB gagal
        if (uploadedKey) {
            await r2.deleteObject(uploadedKey);
        }
        res.status(500).json({
            status: 'error',
            message: 'Gagal menambahkan tanaman',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

/**
 * UPDATE tanaman (Admin only)
 */
exports.updatePlant = async (req, res) => {
    let uploadedKey = null;
    let oldImagePath = null;
    try {
        const { id } = req.params;

        // Validasi ID
        if (!id || isNaN(id)) {
            return res.status(400).json({
                status: 'error',
                message: 'Plant ID tidak valid'
            });
        }

        // Normalize body — request tanpa multipart body bikin req.body undefined
        const body = req.body || {};

        // Coerce is_detectable dari "true"/"false" form-data → boolean
        if (body.is_detectable !== undefined) {
            body.is_detectable = coerceBool(body.is_detectable);
        }

        // Validasi input partial — hanya field yang dikirim yang divalidasi
        const validation = validatePartialPlantInput(body);
        if (!validation.valid) {
            return res.status(400).json({
                status: 'error',
                message: 'Validasi input gagal',
                errors: validation.errors
            });
        }

        // Cek apakah plant ada (sekalian ambil old image_path utk cleanup R2)
        const checkQuery = 'SELECT id, image_path FROM plants WHERE id = $1';
        const checkResult = await pool.query(checkQuery, [id]);
        if (checkResult.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Tanaman tidak ditemukan'
            });
        }
        oldImagePath = checkResult.rows[0].image_path;

        // Build SET clause dinamis dari field yang dikirim. "order" diquote via quoteCol().
        const setClauses = [];
        const values = [];
        let paramIndex = 1;

        for (const [name, spec] of Object.entries(PLANT_FIELD_SPEC)) {
            const value = body[name];
            if (value === undefined) continue;
            setClauses.push(`${quoteCol(name)} = $${paramIndex}`);
            values.push(spec.type === 'string' ? value.trim() : value);
            paramIndex++;
        }

        // Handle reference image (optional) — upload baru ke R2
        if (req.file) {
            const uploaded = await r2.uploadBuffer({
                buffer: req.file.buffer,
                originalName: req.file.originalname,
                contentType: req.file.mimetype,
                prefix: 'plants'
            });
            uploadedKey = uploaded.key;
            setClauses.push(`image_path = $${paramIndex}`);
            values.push(uploaded.url);
            paramIndex++;
        }

        if (setClauses.length === 0) {
            return res.status(400).json({
                status: 'error',
                message: 'Tidak ada field yang dikirim untuk di-update'
            });
        }

        setClauses.push('updated_at = NOW()');
        values.push(id);

        const query = `
            UPDATE plants
            SET ${setClauses.join(', ')}
            WHERE id = $${paramIndex}
            RETURNING *
        `;

        const result = await pool.query(query, values);

        // Setelah DB sukses, hapus old reference image dari R2 (best-effort)
        if (uploadedKey && oldImagePath) {
            await r2.deleteObject(oldImagePath);
        }

        res.json({
            status: 'success',
            message: 'Tanaman berhasil diperbarui',
            data: result.rows[0]
        });
    } catch (err) {
        console.error('Update plant error:', err);
        // Rollback: kalau upload baru ke R2 sukses tapi DB gagal, hapus yg baru
        if (uploadedKey) {
            await r2.deleteObject(uploadedKey);
        }
        res.status(500).json({
            status: 'error',
            message: 'Gagal memperbarui tanaman',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

/**
 * PUT /api/plants/:id/detectable
 * Toggle is_detectable flag pada plant. Hanya admin yg boleh.
 * @body {boolean} is_detectable - Nilai baru (true/false)
 */
exports.setPlantDetectable = async (req, res) => {
    try {
        const { id } = req.params;
        const { is_detectable } = req.body;

        if (!id || isNaN(id)) {
            return res.status(400).json({
                status: 'error',
                message: 'Plant ID tidak valid'
            });
        }

        if (typeof is_detectable !== 'boolean') {
            return res.status(400).json({
                status: 'error',
                message: 'Field "is_detectable" wajib boolean (true/false)'
            });
        }

        const result = await pool.query(
            `UPDATE plants
             SET is_detectable = $1, updated_at = NOW()
             WHERE id = $2
             RETURNING id, common_name, scientific_name, is_detectable, updated_at`,
            [is_detectable, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Tanaman tidak ditemukan'
            });
        }

        res.json({
            status: 'success',
            message: `Plant is_detectable di-set ke ${is_detectable}`,
            data: result.rows[0]
        });
    } catch (err) {
        console.error('Set plant detectable error:', err);
        res.status(500).json({
            status: 'error',
            message: 'Gagal mengubah status detectable',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

/**
 * DELETE tanaman (Admin only)
 */
exports.deletePlant = async (req, res) => {
    try {
        const { id } = req.params;

        // Validasi ID
        if (!id || isNaN(id)) {
            return res.status(400).json({
                status: 'error',
                message: 'Plant ID tidak valid'
            });
        }

        // Cek apakah plant ada (sekalian ambil image_path utk cleanup R2)
        const checkQuery = 'SELECT id, image_path FROM plants WHERE id = $1';
        const checkResult = await pool.query(checkQuery, [id]);
        if (checkResult.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Tanaman tidak ditemukan'
            });
        }
        const oldImagePath = checkResult.rows[0].image_path;

        const query = 'DELETE FROM plants WHERE id = $1 RETURNING id';
        await pool.query(query, [id]);

        // Cleanup R2 object setelah DB sukses (best-effort)
        if (oldImagePath) {
            await r2.deleteObject(oldImagePath);
        }

        res.json({
            status: 'success',
            message: 'Tanaman berhasil dihapus',
            data: { id: parseInt(id) }
        });
    } catch (err) {
        console.error('Delete plant error:', err);
        res.status(500).json({
            status: 'error',
            message: 'Gagal menghapus tanaman',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};
