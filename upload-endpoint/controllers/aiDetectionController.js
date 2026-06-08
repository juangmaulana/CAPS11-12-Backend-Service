const pool = require('../config/db');
const axios = require('axios');
const { validateGeolocation } = require('../utils/validators');
const r2 = require('../services/r2Service');
require('dotenv').config();

const PYTHON_SERVICE_URL = process.env.PYTHON_SERVICE_URL || 'http://localhost:5001';
const HF_SPACE_ID = process.env.HF_SPACE_ID || 'Xyzra/first-model-CAPS12';

// SELECT fragment untuk full plant data via FK plant_id.
// Pakai alias `p` dan quote "order" karena reserved word.
const PLANT_SELECT_FRAGMENT = `
    p.id as plant_id,
    p.common_name as plant_common_name,
    p.scientific_name as plant_scientific_name,
    p.kingdom as plant_kingdom,
    p.phylum as plant_phylum,
    p.class as plant_class,
    p."order" as plant_order,
    p.family as plant_family,
    p.genus as plant_genus,
    p.species as plant_species,
    p.botanical_description as plant_botanical_description,
    p.ecological_information as plant_ecological_information,
    p.enviromental_impact as plant_enviromental_impact,
    p.source_reference as plant_source_reference,
    p.image_path as plant_image_path,
    p.image_reference as plant_image_reference,
    p.is_detectable as plant_is_detectable
`;

// Build plant_match block dari row hasil JOIN.
// Bila plant_id NULL (belum divalidasi / plant ke-delete), return object dgn message
// supaya client punya pesan siap-tampil, tidak perlu cek null lagi.
const buildPlantMatch = (row) => {
    if (!row.plant_id) {
        return {
            plant_id: null,
            message: 'Plant belum ditambahkan atau belum divalidasi'
        };
    }
    return {
        plant_id: row.plant_id,
        common_name: row.plant_common_name,
        scientific_name: row.plant_scientific_name,
        kingdom: row.plant_kingdom,
        phylum: row.plant_phylum,
        class: row.plant_class,
        order: row.plant_order,
        family: row.plant_family,
        genus: row.plant_genus,
        species: row.plant_species,
        botanical_description: row.plant_botanical_description,
        ecological_information: row.plant_ecological_information,
        enviromental_impact: row.plant_enviromental_impact,
        source_reference: row.plant_source_reference,
        image_path: row.plant_image_path,
        image_reference: row.plant_image_reference,
        is_detectable: row.plant_is_detectable
    };
};

/**
 * Upload image dan run AI detection
 * Combines uploadImage + AI detection + save results to database
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @body {number} latitude - Latitude koordinat GPS
 * @body {number} longitude - Longitude koordinat GPS
 * @body {number} elevation - [Optional] Elevation dalam meter
 */
exports.uploadImageWithDetection = async (req, res) => {
    let imageInserted = false;
    let imageId = null;
    let uploadedKey = null;

    try {
        // Validasi file
        if (!req.file) {
            return res.status(400).json({
                status: 'error',
                message: 'Tidak ada file yang diupload'
            });
        }

        // Destructuring dari request
        const { latitude, longitude, elevation } = req.body;

        // Validasi geolocation (shared utils)
        const geo = validateGeolocation(latitude, longitude, elevation);
        if (!geo.valid) {
            return res.status(400).json({ status: 'error', message: geo.error });
        }
        const lat = geo.latitude;
        const lon = geo.longitude;
        const elev = geo.elevation;

        // Data file (memory storage — file ada di buffer)
        const { originalname, mimetype, size, buffer } = req.file;

        console.log(`[AI Detection] Uploading image to R2: ${originalname}`);

        // Step 1: Upload buffer ke R2
        const uploaded = await r2.uploadBuffer({
            buffer,
            originalName: originalname,
            contentType: mimetype,
            prefix: 'images'
        });
        uploadedKey = uploaded.key;
        const fileName = uploaded.key.split('/').pop();

        // Step 2: Insert image ke database (image_path = R2 public URL)
        const insertQuery = `
            INSERT INTO images (file_name, file_size, image_path, latitude, longitude, elevation)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING id, uploaded_at
        `;
        const insertValues = [fileName, size, uploaded.url, lat, lon, elev];
        const insertResult = await pool.query(insertQuery, insertValues);
        imageId = insertResult.rows[0].id;
        imageInserted = true;

        console.log(`[AI Detection] Image saved to DB with ID: ${imageId}, R2 key: ${uploadedKey}`);

        // Step 3: Call HuggingFace Space (Gradio) untuk detection
        console.log(`[AI Detection] Calling HF Space: ${HF_SPACE_ID}`);

        let detectionResult;
        const detectionStartTime = Date.now();

        try {
            // Dynamic import karena @gradio/client adalah ESM-only
            const { Client, handle_file } = await import('@gradio/client');

            // Wrap buffer ke Blob — handle_file menerima Blob/File di Node 18+
            const blob = new Blob([buffer], { type: mimetype || 'image/jpeg' });

            const client = await Client.connect(HF_SPACE_ID);
            const result = await client.predict('/predict', {
                image: handle_file(blob)
            });

            // Gradio response format: result.data = [annotated_image, [{spesies, akurasi, bounding_box}]]
            const rawDetections = Array.isArray(result.data) ? result.data[1] : null;

            // Normalize ke format internal { class, confidence }
            const detections = (rawDetections || []).map(d => ({
                class: d.spesies,
                confidence: d.akurasi,
                bounding_box: d.bounding_box
            }));

            detectionResult = {
                data: {
                    detections,
                    detection_count: detections.length,
                    model: `HF Space: ${HF_SPACE_ID}`,
                    processing_time: ((Date.now() - detectionStartTime) / 1000).toFixed(3) + 's',
                    image_size: null
                }
            };
            console.log(`[AI Detection] Detection successful: ${detections.length} objects found`);
        } catch (hfError) {
            console.error('[AI Detection] HF Space error:', hfError.message);

            return res.status(200).json({
                status: 'success',
                message: 'Image uploaded successfully, but AI detection failed',
                data: {
                    image_id: imageId,
                    filename: fileName,
                    file_size: size,
                    path: uploaded.url,
                    r2_key: uploadedKey,
                    latitude: lat,
                    longitude: lon,
                    elevation: elev,
                    detection: {
                        status: 'failed',
                        error: process.env.NODE_ENV !== 'production' ? hfError.message : 'AI detection unavailable'
                    }
                }
            });
        }

        // Step 3: Save detection results ke database (identifications table)
        // Extract top detection dengan confidence tertinggi
        const detections = detectionResult.data.detections || [];
        const topDetection = detections.length > 0
            ? detections.reduce((max, current) => current.confidence > max.confidence ? current : max)
            : null;

        // Simpan AI response dan hasil detection
        const detectionQuery = `
            INSERT INTO identifications (image_id, confidence, ai_response, is_success, plant_valid, uploaded_by, bounding_box)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING id, identified_at, plant_valid, ranger_id, uploaded_by, bounding_box
        `;

        // Clean up AI response - hanya simpan top detection saja (confidence tertinggi)
        const aiResponse = topDetection ? JSON.stringify({
            class: topDetection.class,
            confidence: topDetection.confidence
        }) : JSON.stringify({
            class: null,
            confidence: 0
        });
        const confidence = topDetection ? topDetection.confidence : 0;
        // plant_valid = true jika confidence masuk range minimum yang dianggap valid
        const PLANT_VALID_THRESHOLD = 0.7;
        const plantValid = topDetection ? confidence >= PLANT_VALID_THRESHOLD : false;
        // bounding_box dari topDetection — disimpan apa adanya ke JSONB column.
        // JSON.stringify supaya driver `pg` kirim sebagai text (cast otomatis ke jsonb di Postgres).
        const boundingBoxValue = topDetection && topDetection.bounding_box !== undefined && topDetection.bounding_box !== null
            ? JSON.stringify(topDetection.bounding_box)
            : null;
        const detectionValues = [
            imageId,
            confidence,
            aiResponse,
            true, // success
            plantValid,
            req.userId || null, // siapa yg upload report (null jika anonymous)
            boundingBoxValue
        ];

        const detectionDbResult = await pool.query(detectionQuery, detectionValues);
        const identificationRow = detectionDbResult.rows[0];
        const identificationId = identificationRow.id;

        console.log(`[AI Detection] Detection saved to DB with ID: ${identificationId}`);

        // Step 4: Return response
        res.status(201).json({
            status: 'success',
            message: 'Image uploaded and AI detection completed',
            data: {
                image: {
                    image_id: imageId,
                    filename: fileName,
                    file_size: size,
                    path: uploaded.url,
                    r2_key: uploadedKey,
                    latitude: lat,
                    longitude: lon,
                    elevation: elev,
                    uploaded_at: insertResult.rows[0].uploaded_at
                },
                identification: {
                    identification_id: identificationId,
                    identified_at: identificationRow.identified_at,
                    model: detectionResult.data.model,
                    detected_plant: topDetection ? topDetection.class : null,
                    confidence: confidence,
                    plant_valid: identificationRow.plant_valid,
                    ranger_id: identificationRow.ranger_id,
                    uploaded_by: identificationRow.uploaded_by,
                    bounding_box: identificationRow.bounding_box,
                    processing_time: detectionResult.data.processing_time,
                    image_size: detectionResult.data.image_size
                }
            }
        });

    } catch (err) {
        console.error('[AI Detection] Error:', err);

        // Rollback: kalau image row gagal di-insert tapi sudah keburu upload ke R2, hapus dari R2.
        if (!imageInserted && uploadedKey) {
            await r2.deleteObject(uploadedKey);
        }

        res.status(500).json({
            status: 'error',
            message: 'Gagal memproses gambar dan deteksi AI',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined,
            image_id: imageInserted ? imageId : null
        });
    }
};

/**
 * Get identification result untuk specific image
 *
 * @param {Object} req - Express request object dengan params.id
 * @param {Object} res - Express response object
 */
exports.getIdentificationResult = async (req, res) => {
    try {
        const { imageId } = req.params;

        if (!imageId || isNaN(imageId)) {
            return res.status(400).json({
                status: 'error',
                message: 'Image ID tidak valid'
            });
        }

        // Get image dan identification result
        const query = `
            SELECT
                img.id as image_id,
                img.file_name,
                img.file_size,
                img.image_path,
                img.latitude,
                img.longitude,
                img.elevation,
                img.uploaded_at,
                ident.id as identification_id,
                ident.ai_response,
                ident.confidence,
                ident.is_success,
                ident.identified_at,
                ident.plant_valid,
                ident.ranger_id,
                ident.uploaded_by,
                ident.notes,
                ident.bounding_box,
                ranger.name as ranger_username,
                uploader.name as uploader_username,
                ${PLANT_SELECT_FRAGMENT}
            FROM images img
            LEFT JOIN identifications ident ON img.id = ident.image_id
            LEFT JOIN plants p ON ident.plant_id = p.id
            LEFT JOIN users ranger ON ident.ranger_id = ranger.id
            LEFT JOIN users uploader ON ident.uploaded_by = uploader.id
            WHERE img.id = $1
            ORDER BY ident.identified_at DESC
            LIMIT 1
        `;

        const result = await pool.query(query, [imageId]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Image tidak ditemukan'
            });
        }

        const row = result.rows[0];
        const aiResponse = row.ai_response ? JSON.parse(row.ai_response) : null;

        res.json({
            status: 'success',
            data: {
                image: {
                    image_id: row.image_id,
                    file_name: row.file_name,
                    file_size: row.file_size,
                    image_path: row.image_path,
                    latitude: row.latitude,
                    longitude: row.longitude,
                    elevation: row.elevation,
                    uploaded_at: row.uploaded_at
                },
                identification: row.identification_id ? {
                    identification_id: row.identification_id,
                    confidence: row.confidence,
                    is_success: row.is_success,
                    identified_at: row.identified_at,
                    plant_valid: row.plant_valid,
                    ranger_id: row.ranger_id,
                    ranger_username: row.ranger_username,
                    uploaded_by: row.uploaded_by,
                    uploader_username: row.uploader_username,
                    notes: row.notes,
                    bounding_box: row.bounding_box,
                    ai_response: aiResponse
                } : null,
                plant_match: buildPlantMatch(row)
            }
        });

    } catch (err) {
        console.error('Get identification error:', err);
        res.status(500).json({
            status: 'error',
            message: 'Gagal mengambil hasil identifikasi',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

/**
 * Get all identifications dengan pagination
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @query {number} page - Page number (default: 1)
 * @query {number} limit - Items per page (default: 10)
 * @query {string} validated - Filter ('true'|'false') sudah/belum divalidasi ranger
 */
exports.getAllIdentifications = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(100, parseInt(req.query.limit) || 10);
        const offset = (page - 1) * limit;

        // Optional filter ?validated=true|false (ranger_id IS NOT NULL / IS NULL)
        let validatedFilter = '';
        if (req.query.validated === 'true') {
            validatedFilter = ' AND ident.ranger_id IS NOT NULL';
        } else if (req.query.validated === 'false') {
            validatedFilter = ' AND ident.ranger_id IS NULL';
        }

        // Get total count
        const countResult = await pool.query(`
            SELECT COUNT(*) as total FROM identifications ident
            WHERE ident.is_success = true${validatedFilter}
        `);
        const total = parseInt(countResult.rows[0].total);

        // Get paginated results
        const query = `
            SELECT
                img.id as image_id,
                img.file_name,
                img.latitude,
                img.longitude,
                img.elevation,
                img.uploaded_at,
                ident.id as identification_id,
                ident.ai_response,
                ident.confidence,
                ident.identified_at,
                ident.plant_valid,
                ident.ranger_id,
                ident.uploaded_by,
                ident.notes,
                ident.bounding_box,
                ranger.name as ranger_username,
                uploader.name as uploader_username,
                ${PLANT_SELECT_FRAGMENT}
            FROM identifications ident
            JOIN images img ON ident.image_id = img.id
            LEFT JOIN plants p ON ident.plant_id = p.id
            LEFT JOIN users ranger ON ident.ranger_id = ranger.id
            LEFT JOIN users uploader ON ident.uploaded_by = uploader.id
            WHERE ident.is_success = true${validatedFilter}
            ORDER BY ident.identified_at DESC
            LIMIT $1 OFFSET $2
        `;

        const result = await pool.query(query, [limit, offset]);

        const identifications = result.rows.map(row => ({
            image: {
                image_id: row.image_id,
                file_name: row.file_name,
                latitude: row.latitude,
                longitude: row.longitude,
                elevation: row.elevation,
                uploaded_at: row.uploaded_at
            },
            identification: {
                identification_id: row.identification_id,
                confidence: row.confidence,
                ai_response: row.ai_response ? JSON.parse(row.ai_response) : null,
                identified_at: row.identified_at,
                plant_valid: row.plant_valid,
                ranger_id: row.ranger_id,
                ranger_username: row.ranger_username,
                uploaded_by: row.uploaded_by,
                uploader_username: row.uploader_username,
                notes: row.notes,
                bounding_box: row.bounding_box
            },
            plant_match: buildPlantMatch(row)
        }));

        res.json({
            status: 'success',
            data: identifications,
            pagination: {
                page,
                limit,
                total,
                total_pages: Math.ceil(total / limit)
            }
        });

    } catch (err) {
        console.error('Get all identifications error:', err);
        res.status(500).json({
            status: 'error',
            message: 'Gagal mengambil data identifikasi',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

/**
 * PUT /api/ai-detect/:id/validate
 * Ranger memvalidasi sebuah identification: assign plant_id yg benar.
 * - ranger_id otomatis di-set ke user yg login
 * - plant_valid default true (boleh di-override lewat body)
 * - notes opsional, HANYA ranger yang boleh isi/edit
 *
 * @body {number} plant_id - ID plant di tabel plants (required jika plant_valid != false)
 * @body {boolean} [plant_valid=true] - Verdict ranger. False = reject report (plant_id boleh null)
 * @body {string} [notes] - Catatan ranger (opsional, max 1000 char). Hanya ranger yang boleh isi.
 */
exports.validateIdentification = async (req, res) => {
    try {
        const { id } = req.params;
        const { plant_id, plant_valid, notes } = req.body;

        if (!id || isNaN(id)) {
            return res.status(400).json({
                status: 'error',
                message: 'Identification ID tidak valid'
            });
        }

        // notes — OPSIONAL, dan HANYA boleh diisi/diubah oleh ranger.
        let notesProvided = false;
        let notesValue = null;
        if (notes !== undefined && notes !== null) {
            if (req.userRole !== 'ranger') {
                return res.status(403).json({
                    status: 'error',
                    message: 'Field "notes" hanya bisa diedit oleh ranger'
                });
            }
            if (typeof notes !== 'string') {
                return res.status(400).json({
                    status: 'error',
                    message: 'Field "notes" harus berupa string'
                });
            }
            if (notes.length > 1000) {
                return res.status(400).json({
                    status: 'error',
                    message: 'Field "notes" maksimal 1000 karakter'
                });
            }
            notesProvided = true;
            notesValue = notes.trim() === '' ? null : notes.trim();
        }

        const verdict = typeof plant_valid === 'boolean' ? plant_valid : true;

        // Kalau verdict = true, plant_id wajib dan harus ada di tabel plants
        let plantIdToSet = null;
        if (verdict) {
            if (plant_id === undefined || plant_id === null || isNaN(plant_id)) {
                return res.status(400).json({
                    status: 'error',
                    message: 'Field "plant_id" wajib diisi saat plant_valid = true'
                });
            }
            const plantCheck = await pool.query('SELECT id FROM plants WHERE id = $1', [plant_id]);
            if (plantCheck.rows.length === 0) {
                return res.status(404).json({
                    status: 'error',
                    message: `Plant dengan ID ${plant_id} tidak ditemukan`
                });
            }
            plantIdToSet = parseInt(plant_id, 10);
        } else if (plant_id !== undefined && plant_id !== null) {
            // verdict = false, tapi user kirim plant_id juga — validasi tetap
            const plantCheck = await pool.query('SELECT id FROM plants WHERE id = $1', [plant_id]);
            if (plantCheck.rows.length === 0) {
                return res.status(404).json({
                    status: 'error',
                    message: `Plant dengan ID ${plant_id} tidak ditemukan`
                });
            }
            plantIdToSet = parseInt(plant_id, 10);
        }

        // Build SET dinamis — notes hanya ikut kalau dikirim (oleh ranger).
        const setClauses = ['plant_id = $1', 'ranger_id = $2', 'plant_valid = $3'];
        const values = [plantIdToSet, req.userId, verdict];
        let paramIndex = 4;
        if (notesProvided) {
            setClauses.push(`notes = $${paramIndex}`);
            values.push(notesValue);
            paramIndex++;
        }
        values.push(id);

        const updateResult = await pool.query(
            `UPDATE identifications
             SET ${setClauses.join(', ')}
             WHERE id = $${paramIndex}
             RETURNING id, image_id, plant_id, confidence, plant_valid,
                       ranger_id, uploaded_by, notes, identified_at`,
            values
        );

        if (updateResult.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Identification tidak ditemukan'
            });
        }

        // Re-fetch dengan join supaya response konsisten dengan GET
        const joined = await pool.query(
            `SELECT
                 ident.id as identification_id,
                 ident.image_id,
                 ident.confidence,
                 ident.plant_valid,
                 ident.ranger_id,
                 ident.uploaded_by,
                 ident.notes,
                 ident.bounding_box,
                 ident.identified_at,
                 ranger.name as ranger_username,
                 uploader.name as uploader_username,
                 ${PLANT_SELECT_FRAGMENT}
             FROM identifications ident
             LEFT JOIN plants p ON ident.plant_id = p.id
             LEFT JOIN users ranger ON ident.ranger_id = ranger.id
             LEFT JOIN users uploader ON ident.uploaded_by = uploader.id
             WHERE ident.id = $1`,
            [id]
        );
        const row = joined.rows[0];

        res.json({
            status: 'success',
            message: verdict
                ? 'Identification berhasil divalidasi'
                : 'Identification ditandai sebagai tidak valid',
            data: {
                identification: {
                    identification_id: row.identification_id,
                    image_id: row.image_id,
                    confidence: row.confidence,
                    plant_valid: row.plant_valid,
                    ranger_id: row.ranger_id,
                    ranger_username: row.ranger_username,
                    uploaded_by: row.uploaded_by,
                    uploader_username: row.uploader_username,
                    notes: row.notes,
                    bounding_box: row.bounding_box,
                    identified_at: row.identified_at
                },
                plant_match: buildPlantMatch(row)
            }
        });

    } catch (err) {
        console.error('[validateIdentification] error:', err);
        res.status(500).json({
            status: 'error',
            message: 'Gagal memvalidasi identification',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
};

/**
 * Health check untuk Python service
 */
exports.checkPythonService = async (req, res) => {
    try {
        const response = await axios.get(
            `${PYTHON_SERVICE_URL}/health`,
            { timeout: 5000 }
        );

        res.json({
            status: 'success',
            ai_service: {
                status: response.data.status,
                model_loaded: response.data.model_loaded
            }
        });

    } catch (err) {
        console.error('Python service health check error:', err.message);
        res.status(503).json({
            status: 'error',
            message: 'AI service unavailable'
        });
    }
};
