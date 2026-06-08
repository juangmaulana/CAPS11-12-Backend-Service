const express = require('express');
const router = express.Router();
const upload = require('../middlewares/uploadMiddleware');
const { uploadImage, uploadToR2, removeFromR2, getImageStats, getImageById } = require('../controllers/uploadController');
const aiDetectionController = require('../controllers/aiDetectionController');
const plantsController = require('../controllers/plantsController');
const locationController = require('../controllers/locationController');
const { verifyToken, verifyTokenOptional, checkRole } = require('../middlewares/authMiddleware');

// ============== AI DETECTION ROUTES ==============
/**
 * POST /api/ai-detect
 * Upload image dengan AI detection.
 * Body: latitude, longitude (required), elevation (optional)
 * File: image (multipart/form-data)
 *
 * Auth: OPTIONAL — guest boleh upload (uploaded_by jadi NULL).
 *       Kalau ada Authorization header, token harus valid; uploaded_by = user id.
 */
router.post('/ai-detect', verifyTokenOptional, upload.single('image'), aiDetectionController.uploadImageWithDetection);

/**
 * GET /api/ai-detect/:imageId
 * Get identification result untuk specific image
 */
router.get('/ai-detect/:imageId', aiDetectionController.getIdentificationResult);

/**
 * GET /api/ai-identifications
 * Get all identifications dengan pagination
 * Query: page, limit, validated (true|false untuk filter sudah/belum divalidasi)
 */
router.get('/ai-identifications', aiDetectionController.getAllIdentifications);

/**
 * PUT /api/ai-detect/:id/validate
 * Ranger memvalidasi report identification:
 *   - assign plant_id (plant yg sebenarnya)
 *   - auto set ranger_id = user yg login
 *   - set plant_valid (default true; kirim false utk reject)
 * Body: { plant_id: number, plant_valid?: boolean }
 */
router.put(
    '/ai-detect/:id/validate',
    verifyToken,
    checkRole(['admin', 'ranger']),
    aiDetectionController.validateIdentification
);

/**
 * GET /api/ai-service/health
 * Check if Python service is running
 */
router.get('/ai-service/health', aiDetectionController.checkPythonService);



// NOTE: `/images` route and `getUserImages` removed per request.

/**
 * POST /api/upload
 * Upload image tanpa AI detection — disimpan ke Cloudflare R2.
 * Body: latitude, longitude (required), elevation (optional)
 * File: image (multipart/form-data)
 */
router.post('/upload', upload.single('image'), uploadImage);

/**
 * POST /api/upload/r2
 * Upload file langsung ke Cloudflare R2 dan kembalikan path/URL publiknya.
 * Tidak menyimpan ke database — murni storage upload.
 * File: image (multipart/form-data)
 * Body: prefix (optional) — folder di bucket, default 'uploads'
 */
router.post('/upload/r2', upload.single('image'), uploadToR2);

/**
 * DELETE /api/upload/r2
 * Hapus file dari Cloudflare R2 berdasarkan key atau URL publiknya.
 * Tidak menyentuh database — murni storage delete.
 * Body: { key } — R2 key atau URL publik (boleh juga via query ?key=...)
 */
router.delete('/upload/r2', removeFromR2);

/**
 * GET /api/images/stats
 * Ambil statistik report gambar
 */
router.get('/images/stats', getImageStats);

/**
 * GET /api/images/:id
 * Ambil detail gambar spesifik
 */
router.get('/images/:id', getImageById);

// ============== PLANTS ROUTES ==============
// GET - Get semua tanaman (dengan pagination & search)
/**
 * GET /api/plants
 * Ambil semua data tanaman
 * @query {number} limit - Items per page (default: 10, max: 100)
 * @query {number} page - Nomor halaman (default: 1)
 * @query {string} search - Cari berdasarkan nama umum atau ilmiah
 */
router.get('/plants', plantsController.getPlants);

// GET - Get tanaman berdasarkan ID
/**
 * GET /api/plants/:id
 * Ambil detail tanaman spesifik
 */
router.get('/plants/:id', plantsController.getPlantById);

// POST - Create tanaman baru dengan reference image (ranger only)
/**
 * POST /api/plants
 * Tambah tanaman baru dengan reference image. SEMUA field wajib.
 * @body {string} scientific_name - Nama ilmiah (required, max 100)
 * @body {string} common_name - Nama umum (required, max 100)
 * @body {string} kingdom - Kingdom (required, max 1000)
 * @body {string} phylum - Phylum (required, max 100)
 * @body {string} class - Class (required, max 100)
 * @body {string} order - Order (required, max 100)
 * @body {string} family - Family (required, max 100)
 * @body {string} genus - Genus (required, max 100)
 * @body {string} species - Species (required, max 1000)
 * @body {string} botanical_description - Deskripsi botani (required, max 1000)
 * @body {string} ecological_information - Info ekologi (required, max 1000)
 * @body {string} enviromental_impact - Dampak lingkungan (required, max 1000)
 * @body {string} source_reference - Source reference (required, max 1000)
 * @body {string} image_reference - Image reference / citation (required, max 1000)
 * @body {boolean} [is_detectable=false] - Flag detectable (optional)
 * @body {file} reference_image - File gambar reference (required, upload ke R2)
 */
router.post('/plants', verifyToken, checkRole(['admin', 'ranger']), upload.single('reference_image'), plantsController.createPlant);

// PUT - Update tanaman (ranger only)
/**
 * PUT /api/plants/:id
 * Update data tanaman dan change reference image (optional)
 */
router.put('/plants/:id', verifyToken, checkRole(['admin', 'ranger']), upload.single('reference_image'), plantsController.updatePlant);

// PUT - Toggle is_detectable (admin only)
/**
 * PUT /api/plants/:id/detectable
 * Set flag is_detectable. Hanya admin.
 * Body: { is_detectable: boolean }
 */
router.put('/plants/:id/detectable', verifyToken, checkRole(['admin']), plantsController.setPlantDetectable);

// DELETE - Delete tanaman (ranger only)
/**
 * DELETE /api/plants/:id
 * Hapus data tanaman
 */
router.delete('/plants/:id', verifyToken, checkRole(['admin', 'ranger']), plantsController.deletePlant);

// ============== LOCATIONS ROUTES ==============
// GET - Get semua lokasi unik (distinct coordinates)
/**
 * GET /api/locations
 * Ambil semua lokasi unik dari images
 * @query {number} limit - Items per page (default: 20, max: 100)
 * @query {number} page - Nomor halaman (default: 1)
 * @query {string} species - [Optional] Filter lokasi yang punya plant match
 *   (ILIKE pada common_name / scientific_name / species lewat identifications)
 */
router.get('/locations', locationController.getLocations);

// GET - Get detail lokasi (images di lokasi tertentu)
/**
 * GET /api/locations/details
 * Ambil semua gambar di koordinat spesifik
 * @query {number} latitude - Latitude (required)
 * @query {number} longitude - Longitude (required)
 * @query {string} species - [Optional] Filter image yang punya plant match
 */
router.get('/locations/details', locationController.getLocationDetails);

// GET - Get gambar terdekat dalam radius
/**
 * GET /api/locations/nearby
 * Cari gambar dalam radius tertentu
 * @query {number} latitude - Latitude pusat (required)
 * @query {number} longitude - Longitude pusat (required)
 * @query {number} radius - Radius dalam km (default: 5, max: 100)
 * @query {string} species - [Optional] Filter image yang punya plant match
 */
router.get('/locations/nearby', locationController.getImagesNearby);

// GET - Get statistik lokasi
/**
 * GET /api/locations/stats
 * Ambil statistik lokasi dari semua gambar
 */
router.get('/locations/stats', locationController.getLocationStats);



module.exports = router;
