# Upload Endpoint Service — TAMAN BALURAN

Service untuk semua fitur upload yang sebelumnya ada di `Backend - week 1`. Rencananya jadi 1 backend service untuk mobile dan website.

- **Database**: PostgreSQL `TAMAN_BALURAN` (set via `DB_NAME` di `.env`).
- **File storage**: Cloudflare R2 (S3-compatible) — **tidak ada penyimpanan file lokal**. URL publik R2 disimpan di kolom `image_path` di tabel `images` & `plants`.

---

## Daftar Isi

1. [Perbedaan dengan Backend Mobile](#perbedaan-dengan-backend-mobile)
2. [Setup](#setup)
3. [Setup Cloudflare R2](#setup-cloudflare-r2)
4. [Daftar Endpoint](#daftar-endpoint)
5. [Skema Database](#skema-database)
6. [Tutorial Postman](#tutorial-postman)
   - [A. Persiapan Postman](#a-persiapan-postman)
   - [B. Upload Gambar Biasa (tanpa AI)](#b-upload-gambar-biasa-tanpa-ai)
   - [B2. Upload Langsung ke R2 (balas path saja)](#b2-upload-langsung-ke-r2-balas-path-saja)
   - [B3. Hapus File dari R2 (by key/URL)](#b3-hapus-file-dari-r2-by-keyurl)
   - [C. Upload Gambar + AI Detection](#c-upload-gambar--ai-detection)
   - [D. Get Hasil Identifikasi](#d-get-hasil-identifikasi)
   - [E. Validate Identification (Ranger)](#e-validate-identification-ranger)
   - [F. Get Image / Statistik](#f-get-image--statistik)
   - [G. Plants CRUD](#g-plants-crud-butuh-jwt)
   - [H. Locations](#h-locations)
7. [Catatan integrasi dengan auth-service](#catatan-integrasi-dengan-auth-service)
8. [Struktur Folder](#struktur-folder)

---

## Perbedaan dengan Backend Mobile

 **Backend Mobile** adalah monolith lama yang berisi auth + admin + upload + email dalam 1 service. `upload-endpoint` adalah hasil pemisahan domain upload dari monolith itu — supaya bisa dipakai sebagai 1 backend service untuk mobile **dan** website, sambil auth dipisah ke `auth-service`.

### Ringkasan perbedaan

| Aspek | Backend Mobile (monolith) | upload-endpoint (service ini) |
| --- | --- | --- |
| Scope | Auth + Admin + Upload + Plants + Locations + Email | Hanya Upload + AI Detection + Plants + Locations |
| Database (`DB_NAME`) | `BRINJOGJA` | **`TAMAN_BALURAN`** |
| File storage | Cloudflare R2 | Cloudflare R2 (sama) |
| Migration | Consolidated 1 file | Consolidated 1 file (sama) |
| Auth endpoints | ✅ register/login/logout/forgot-password/reset-password | ❌ tidak ada (delegasi ke `auth-service`) |
| Admin endpoints | ✅ `/api/admin/users`, `/api/admin/users/:id/role` | ❌ tidak ada |
| Email/SMTP service | ✅ `services/emailService.js` + `nodemailer` (auth email) | ⚠️ `services/emailService.js` + `nodemailer` — **hanya notifikasi spesies baru ke admin**, bukan auth email |
| Rate limiting | ✅ `rateLimitMiddleware.js` + `express-rate-limit` | ❌ tidak ada (tidak ada endpoint login utk dilindungi) |
| Seed script admin | ✅ `npm run seed:admin` | ✅ `npm run seed:admin` (provisi admin pertama di tabel `users` bersama; self-register tidak bisa bikin admin) |
| Python AI service lokal | ✅ folder `python-service/` + `venv/` | ❌ hanya pakai HuggingFace Space remote |
| Endpoint `/api/upload/r2` | ❌ tidak ada | ✅ **baru** — `POST` upload langsung ke R2 (balas URL, tanpa DB) & `DELETE` hapus by key/URL |
| `authMiddleware` | `verifyToken`, `checkRole` | `verifyToken`, `checkRole`, **+ `verifyTokenOptional`** |

### Endpoint yang **dihapus** dari Backend Mobile (tidak ada di sini)

Domain auth & admin sekarang tanggung jawab `auth-service`:

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`
- `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
- `GET  /api/auth/profile`
- `GET  /api/admin/users`, `PATCH /api/admin/users/:id/role`

JWT untuk endpoint protected di service ini (POST/PUT/DELETE plants, validate identification) **harus diambil dari `auth-service`** dulu, lalu dikirim sebagai `Authorization: Bearer <token>`. Karena `JWT_SECRET` dan database `TAMAN_BALURAN` dishare, token-nya valid di kedua service.

### Endpoint yang **ditambahkan** di sini (tidak ada di Backend Mobile)

- `POST /api/upload/r2` — upload file langsung ke Cloudflare R2 dan balas URL publik. Tidak menyimpan apa pun ke DB. Berguna untuk frontend yang butuh upload aset (avatar, banner, dll) terpisah dari flow report image.
- `DELETE /api/upload/r2` — hapus file dari R2 berdasarkan key/URL publik. Tidak menyentuh DB. Pasangan dari `POST /api/upload/r2` untuk membersihkan aset yang tak terpakai.

### File yang **tidak dibawa** dari Backend Mobile

- `controllers/authController.js`, `controllers/adminController.js`
- `routes/authRoutes.js`, `routes/adminRoutes.js`
- `services/emailService.js` (auth email lama — **tidak dibawa**; ada `services/emailService.js` *baru* di sini khusus notifikasi spesies, lihat bawah)
- `middlewares/rateLimitMiddleware.js`
- `scripts/dbFresh.js`
- `python-service/`, `venv/`, `first-model-CAPS12/`, `setup.bat`

> `scripts/seedAdmin.js` **dibawa** (disesuaikan ke skema `users` bersama:
> kolom `name`/`password_hash`, hash via `bcryptjs`) — `npm run seed:admin`.

### Konfigurasi yang berbeda

- `.env`:
  - `DB_NAME` ganti `BRINJOGJA` → `TAMAN_BALURAN`
  - Dihapus: `JWT_EXPIRE`, `AUTH_RATE_LIMIT_*`, `UPLOAD_PATH`
  - **Di-add lagi (notifikasi spesies baru)**: `SMTP_HOST/PORT/SECURE/USER/PASSWORD`, `SMTP_FROM`, `APP_NAME` — semua opsional & best-effort (server tetap jalan kalau kosong; email cuma tidak terkirim). Boleh pakai akun SMTP yang sama dengan auth-service.
  - Tetap: `DB_*`, `JWT_SECRET`, `CORS_ORIGINS`, `MAX_FILE_SIZE`, `PYTHON_SERVICE_URL`, `HF_SPACE_ID`, semua `R2_*`, `ADMIN_EMAIL/USERNAME/PASSWORD` + `BCRYPT_ROUNDS` (dipakai `seed:admin`)
- `package.json` — drop: `express-rate-limit`, `form-data`. **`nodemailer` di-add lagi** (notifikasi spesies baru). Tetap: `@aws-sdk/client-s3`, `@gradio/client`, `axios`, `bcryptjs` (utk `seed:admin`), `cors`, `db-migrate*`, `dotenv`, `express`, `jsonwebtoken`, `morgan`, `multer`, `pg`.
- `server.js` — hanya mount `uploadRoutes`. Tidak ada `authRoutes` / `adminRoutes`. Static `/uploads` juga dihapus (semua file di R2).

---

## Setup

```powershell
npm install
copy .env.example .env       # edit DB_*, JWT_SECRET, R2_*, ADMIN_* (lihat bawah)
npm run db:migrate
npm run seed:admin           # (opsional) buat admin pertama dari ADMIN_* di .env
npm run dev
```

> `seed:admin` butuh `ADMIN_EMAIL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` (≥8 char)
> di `.env`. Admin ini bisa langsung login lewat **auth-service** (hash bcrypt
> kompatibel). Ini satu-satunya cara bikin admin — register publik hanya bikin `visitor`.

Server jalan di `http://localhost:5000`.

> ⚠️ `assertEnv` di startup akan exit kalau `DB_*` atau `JWT_SECRET` (min 32 char) belum diisi. R2 keys hanya `warn` di startup, tapi semua endpoint upload akan gagal kalau belum diisi.

---

## Setup Cloudflare R2

File **tidak disimpan lokal** — semua langsung di-upload ke Cloudflare R2 lewat `services/r2Service.js`.

1. Buat akun Cloudflare → buka **R2** di sidebar.
2. **Create bucket** (misal `taman-baluran-uploads`). Catat nama bucket.
3. **Account ID**: dashboard kanan-atas/sidebar. Isi ke `R2_ACCOUNT_ID`.
4. **API Token**: di R2 → "Manage R2 API Tokens" → "Create API Token" → role **Object Read & Write** → pilih bucket-mu. Catat `Access Key ID` dan `Secret Access Key`.
5. **Enable public access** untuk bucket (Settings → Public access) supaya file bisa diakses dari URL (`pub-xxxx.r2.dev`) — copy URL-nya ke `R2_PUBLIC_BASE_URL`. Atau pasang custom domain.
6. Isi semua ke `.env`:
   ```env
   R2_ACCOUNT_ID=xxxxxxxxxxxxxxxxxxxxxxxx
   R2_ACCESS_KEY_ID=xxxxxxxxxxxx
   R2_SECRET_ACCESS_KEY=xxxxxxxxxxxx
   R2_BUCKET_NAME=taman-baluran-uploads
   R2_PUBLIC_BASE_URL=https://pub-xxxxxxxx.r2.dev
   ```

**Struktur folder di bucket:**
- `images/<timestamp>-<random>.<ext>` — file dari upload report (POST `/api/upload`, `/api/ai-detect`).
- `plants/<timestamp>-<random>.<ext>` — reference image plant (POST/PUT `/api/plants`).

**Rollback**: kalau DB gagal insert setelah upload sukses ke R2, controller akan otomatis `r2.deleteObject()` (best-effort cleanup).

---

## Daftar Endpoint

| Method | URL                                | Auth                       | Keterangan                                         |
| ------ | ---------------------------------- | -------------------------- | -------------------------------------------------- |
| POST   | `/api/upload`                      | -                          | Upload gambar + geolocation ke R2 (no AI)          |
| POST   | `/api/upload/r2`                   | -                          | Upload file ke R2, langsung balas path/URL (no DB) |
| DELETE | `/api/upload/r2`                   | -                          | Hapus file dari R2 by key/URL (no DB)              |
| POST   | `/api/ai-detect`                   | optional (visitor jadi guest)| Upload gambar + AI detection                     |
| GET    | `/api/ai-detect/:imageId`          | -                          | Hasil identifikasi 1 image (+ data plant lengkap)  |
| GET    | `/api/ai-identifications`          | -                          | List identifikasi (pagination + filter validated)  |
| PUT    | `/api/ai-detect/:id/validate`      | JWT (admin/ranger)         | Ranger validasi identification + assign plant_id (+ notes ranger-only) |
| GET    | `/api/ai-service/health`           | -                          | Health check Python AI service                     |
| GET    | `/api/images/:id`                  | -                          | Detail gambar                                      |
| GET    | `/api/images/stats`                | -                          | Statistik gambar                                   |
| GET    | `/api/plants`                      | -                          | List tanaman (pagination + search)                 |
| GET    | `/api/plants/:id`                  | -                          | Detail tanaman                                     |
| POST   | `/api/plants`                      | JWT (admin/ranger)         | Tambah tanaman + reference image (file wajib); email admin kalau ranger |
| PUT    | `/api/plants/:id`                  | JWT (admin/ranger)         | Update tanaman partial                             |
| PUT    | `/api/plants/:id/detectable`       | JWT (admin)                | Toggle flag `is_detectable`                        |
| DELETE | `/api/plants/:id`                  | JWT (admin/ranger)         | Hapus tanaman (+ R2 cleanup)                       |
| GET    | `/api/locations`                   | -                          | List lokasi unik dari images (filter `?species=`)  |
| GET    | `/api/locations/details`           | -                          | Image-image di koordinat tertentu (filter `?species=`) |
| GET    | `/api/locations/nearby`            | -                          | Image dalam radius tertentu (Haversine) (filter `?species=`) |
| GET    | `/api/locations/stats`             | -                          | Statistik lokasi                                   |

---

## Skema Database

Migration `migrations/20250307120000-initial-schema.js` membuat semua tabel sekaligus (consolidated).

**`images`** — file_name, file_size, image_path (URL R2), latitude, longitude, elevation, uploaded_at.

**`plants`** — semua NOT NULL kecuali `is_detectable`:
- Identitas: `scientific_name`, `common_name`
- Taxonomy: `kingdom`, `phylum`, `class`, `"order"` (reserved word — wajib diquote), `family`, `genus`, `species`
- Konten: `botanical_description`, `ecological_information`, `enviromental_impact`, `source_reference`, `image_reference`
- Meta: `image_path` (URL R2), `is_detectable` (default FALSE), **`uploaded_by`** (FK `users`, nullable — user yang menambah spesies; dipakai utk notifikasi admin), `created_at`, `updated_at`. Kolom `uploaded_by` ditambahkan via migration [20260608120000-add-uploaded-by-to-plants.js](migrations/20260608120000-add-uploaded-by-to-plants.js) — additif & non-destruktif.

**`identifications`** — image_id (FK images), plant_id (FK plants, nullable sampai divalidasi), confidence, ai_response (JSON text), is_success, **`plant_valid`** (auto true kalau confidence ≥ 0.7), **`ranger_id`** (siapa yg validate), **`uploaded_by`** (siapa yg upload, null kalau guest), **`notes`** (TEXT, nullable — catatan ranger pas validate, max 1000 char, hanya ranger yang boleh isi/edit), **`bounding_box`** (JSONB, nullable — koordinat bounding box top detection dari AI; format apa adanya dari model, untuk YOLO biasanya `[x1, y1, x2, y2]` pixel). Kolom `notes` ditambahkan via migration [20260606140000-add-notes-to-identifications.js](migrations/20260606140000-add-notes-to-identifications.js); kolom `bounding_box` lewat [20260607150000-add-bounding-box-to-identifications.js](migrations/20260607150000-add-bounding-box-to-identifications.js). Keduanya additif & non-destruktif.

**`users`, `roles`, `revoked_tokens`, `password_reset_codes`** — diperlukan oleh `verifyToken` middleware (dipakai bersama auth-service yang share database yang sama).

---

## Tutorial Postman

> Base URL: `http://localhost:5000` (sesuaikan kalau `PORT` di `.env` diubah).

### A. Persiapan Postman

1. Buat **Collection** baru di Postman, kasih nama `Upload Endpoint - TAMAN BALURAN`.
2. Buat **Environment** dengan variable:
   - `base_url` = `http://localhost:5000`
   - `token` = (kosong dulu — diisi setelah login di auth-service)
3. Setiap request di bawah pakai URL `{{base_url}}/api/...`.

> 💡 **Auto-set token**: di tab **Tests** request login auth-service:
> ```javascript
> pm.environment.set("token", pm.response.json().token);
> ```

---

### B. Upload Gambar Biasa (tanpa AI)

Upload gambar + simpan koordinat GPS ke database. File langsung dikirim ke Cloudflare R2; kolom `image_path` di DB berisi URL publik R2 (bukan path lokal).

- **Method**: `POST`
- **URL**: `{{base_url}}/api/upload`
- **Body**: pilih tab **form-data**

| Key       | Type | Value                            | Keterangan        |
| --------- | ---- | -------------------------------- | ----------------- |
| image     | File | (pilih .jpg/.jpeg/.png/.gif)     | Required, max 5MB |
| latitude  | Text | `-8.282`                         | Required, -90..90 |
| longitude | Text | `114.456`                        | Required,-180..180|
| elevation | Text | `120`                            | Optional, meter   |

- **Expected** (`201 Created`):
```json
{
  "status": "success",
  "message": "Gambar berhasil diupload ke R2 dengan lokasi dan elevation",
  "data": {
    "image_id": 1,
    "filename": "1778490244971-9d1e2f3a4b5c6d7e.jpeg",
    "file_size": 123456,
    "path": "https://pub-xxxxxxxx.r2.dev/images/1778490244971-9d1e2f3a4b5c6d7e.jpeg",
    "r2_key": "images/1778490244971-9d1e2f3a4b5c6d7e.jpeg",
    "latitude": "-8.28200000",
    "longitude": "114.45600000",
    "elevation": "120.00",
    "uploaded_at": "2026-05-25T10:30:00.000Z"
  }
}
```

> ⚠️ Jangan set header `Content-Type` manual. Postman auto-set `multipart/form-data` dengan boundary yang benar.

| Skenario                       | Expected                                        |
| ------------------------------ | ----------------------------------------------- |
| Tidak kirim file               | `400 "Tidak ada file yang diupload"`            |
| File bukan gambar              | `400 "Hanya file gambar yang diperbolehkan!"`   |
| File > 5MB                     | `400 "File too large"`                          |
| Latitude/longitude kosong      | `400 "Latitude dan longitude harus disediakan"` |
| Latitude di luar -90..90       | `400 "Latitude harus antara -90 dan 90"`        |

---

### B2. Upload Langsung ke R2 (balas path saja)

Endpoint paling sederhana: kirim 1 file, file langsung di-upload ke Cloudflare R2, dan response langsung berisi **path/URL publik**-nya. **Tidak menyimpan apa pun ke database**, tidak butuh latitude/longitude. Cocok dipakai kalau frontend cuma butuh URL gambar (misal untuk preview, atau disimpan sendiri oleh service lain).

- **Method**: `POST`
- **URL**: `{{base_url}}/api/upload/r2`
- **Auth**: tidak perlu
- **Body**: pilih tab **form-data**

| Key    | Type | Value                          | Keterangan                                   |
| ------ | ---- | ------------------------------ | -------------------------------------------- |
| image  | File | (pilih .jpg/.jpeg/.png/.gif)   | Required, max 5MB                            |
| prefix | Text | `uploads`                      | Optional — folder di bucket (default `uploads`) |

- **Expected** (`201 Created`):
```json
{
  "status": "success",
  "message": "File berhasil diupload ke R2",
  "data": {
    "path": "https://pub-xxxxxxxx.r2.dev/uploads/1778490244971-9d1e2f3a4b5c6d7e.jpeg",
    "url": "https://pub-xxxxxxxx.r2.dev/uploads/1778490244971-9d1e2f3a4b5c6d7e.jpeg",
    "r2_key": "uploads/1778490244971-9d1e2f3a4b5c6d7e.jpeg",
    "filename": "1778490244971-9d1e2f3a4b5c6d7e.jpeg",
    "file_size": 123456,
    "content_type": "image/jpeg"
  }
}
```

> `path` dan `url` isinya sama (URL publik R2) — `path` disediakan biar konsisten dengan endpoint lain. Kalau `prefix` dikirim (misal `plants` atau `avatar`), file masuk ke folder itu di bucket: `https://pub-xxx.r2.dev/<prefix>/<file>`.

**Contoh dengan cURL:**
```bash
curl -X POST http://localhost:5000/api/upload/r2 \
  -F "image=@/path/ke/foto.jpg" \
  -F "prefix=uploads"
```

**Contoh dengan JavaScript (fetch):**
```javascript
const form = new FormData();
form.append("image", fileInput.files[0]);   // dari <input type="file">
form.append("prefix", "uploads");            // optional

const res = await fetch("http://localhost:5000/api/upload/r2", {
  method: "POST",
  body: form,                                 // jangan set Content-Type manual
});
const { data } = await res.json();
console.log(data.path);                        // URL publik R2 — siap dipakai
```

| Skenario          | Expected                                       |
| ----------------- | ---------------------------------------------- |
| Tidak kirim file  | `400 "Tidak ada file yang diupload"`           |
| File bukan gambar | `400 "Hanya file gambar yang diperbolehkan!"`  |
| File > 5MB        | `400 "File too large"`                         |

---

### B3. Hapus File dari R2 (by key/URL)

Kebalikan dari B2: hapus 1 file dari Cloudflare R2 berdasarkan **R2 key** atau **URL publik**-nya. **Tidak menyentuh database** — murni storage delete. Biasanya dipakai untuk membersihkan file hasil B2 yang sudah tidak terpakai.

- **Method**: `DELETE`
- **URL**: `{{base_url}}/api/upload/r2`
- **Auth**: tidak perlu
- **Body** (raw → JSON) — kirim `key` (boleh R2 key mentah atau URL publik penuh):
```json
{ "key": "uploads/1778490244971-9d1e2f3a4b5c6d7e.jpeg" }
```
atau:
```json
{ "key": "https://pub-xxxxxxxx.r2.dev/uploads/1778490244971-9d1e2f3a4b5c6d7e.jpeg" }
```

> Alternatif: bisa juga lewat query string tanpa body → `DELETE {{base_url}}/api/upload/r2?key=uploads/1778490244971-...jpeg`.

- **Expected** (`200 OK`):
```json
{
  "status": "success",
  "message": "File berhasil dihapus dari R2",
  "data": { "r2_key": "uploads/1778490244971-9d1e2f3a4b5c6d7e.jpeg" }
}
```

**Contoh dengan cURL:**
```bash
curl -X DELETE "http://localhost:5000/api/upload/r2" \
  -H "Content-Type: application/json" \
  -d '{"key":"uploads/1778490244971-9d1e2f3a4b5c6d7e.jpeg"}'
```

**Contoh dengan JavaScript (fetch):**
```javascript
const res = await fetch("http://localhost:5000/api/upload/r2", {
  method: "DELETE",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ key: "uploads/1778490244971-9d1e2f3a4b5c6d7e.jpeg" }),
});
const out = await res.json();
console.log(out.message);
```

> ℹ️ Delete di R2 bersifat **idempotent**: kalau key-nya tidak ada (sudah terhapus / salah ketik tapi formatnya valid), tetap balas `200` — bukan error. Kirim URL dari bucket lain / format aneh → key tidak bisa diekstrak → `400`.

| Skenario                                   | Expected                                                     |
| ------------------------------------------ | ------------------------------------------------------------ |
| `key` tidak dikirim                        | `400 "Field \"key\" (R2 key atau URL publik) wajib ..."`     |
| URL bukan dari bucket R2 ini (tak terbaca) | `400 "Key/URL tidak valid — kirim R2 key atau URL publik ..."` |

---

### C. Upload Gambar + AI Detection

Upload gambar lalu langsung deteksi spesies via HuggingFace Space (Gradio). **Auth opsional** — kalau ada token, `uploaded_by` di DB diisi user-id; tanpa token diperbolehkan (guest), `uploaded_by` jadi NULL.

- **Method**: `POST`
- **URL**: `{{base_url}}/api/ai-detect`
- **Headers** (opsional): `Authorization: Bearer {{token}}`
- **Body**: **form-data** (sama dengan endpoint upload biasa)

| Key       | Type | Value           |
| --------- | ---- | --------------- |
| image     | File | (pilih file)    |
| latitude  | Text | `-8.282`        |
| longitude | Text | `114.456`       |
| elevation | Text | `120` (opsional)|

- **Expected sukses** (`201 Created`):
```json
{
  "status": "success",
  "message": "Image uploaded and AI detection completed",
  "data": {
    "image": {
      "image_id": 2,
      "filename": "1778490244971-...jpeg",
      "file_size": 123456,
      "path": "https://pub-xxxxxxxx.r2.dev/images/...",
      "r2_key": "images/...",
      "latitude": "-8.28200000",
      "longitude": "114.45600000",
      "elevation": "120.00",
      "uploaded_at": "..."
    },
    "identification": {
      "identification_id": 1,
      "model": "HF Space: Xyzra/first-model-CAPS12",
      "detected_plant": "Acacia nilotica",
      "confidence": 0.87,
      "plant_valid": true,
      "ranger_id": null,
      "uploaded_by": 5,
      "bounding_box": [120, 80, 540, 460],
      "processing_time": "2.345s"
    }
  }
}
```

- `plant_valid` di-set otomatis ke `true` kalau `confidence ≥ 0.7` (threshold di `aiDetectionController.js`), else `false`.
- `ranger_id` masih NULL — baru terisi setelah ranger pakai endpoint **E** (`/api/ai-detect/:id/validate`).
- `bounding_box` disimpan sebagai **JSONB** di tabel `identifications` — formatnya **apa adanya dari AI**. Untuk model YOLO (`Xyzra/first-model-CAPS12`) biasanya `[x1, y1, x2, y2]` dalam pixel image asli (top-left + bottom-right). Frontend interpret sesuai konvensi model. Kalau AI tidak detect apa-apa → `null`.
- **Kalau AI gagal** (HF Space down/timeout): tetap `200 OK`, image sudah tersimpan tapi tidak ada baris di `identifications`:
```json
{
  "status": "success",
  "message": "Image uploaded successfully, but AI detection failed",
  "data": {
    "image_id": 2,
    "detection": { "status": "failed", "error": "..." }
  }
}
```

> 💡 Catat `image_id` dan `identification_id` dari response.

---

### D. Get Hasil Identifikasi

#### D1. Hasil untuk 1 image spesifik

- **Method**: `GET`
- **URL**: `{{base_url}}/api/ai-detect/2`  (ganti `2` dengan `image_id`)
- **Expected** (`200 OK`):
```json
{
  "status": "success",
  "data": {
    "image": { "image_id": 2, "image_path": "https://pub-xxx.r2.dev/images/...", "..." : "..." },
    "identification": {
      "identification_id": 1,
      "confidence": "0.87",
      "is_success": true,
      "plant_valid": true,
      "ranger_id": 3,
      "ranger_username": "ranger_budi",
      "uploaded_by": 5,
      "uploader_username": "user_dewi",
      "identified_at": "...",
      "bounding_box": [120, 80, 540, 460],
      "ai_response": { "class": "Acacia nilotica", "confidence": 0.87 }
    },
    "plant_match": {
      "plant_id": 12,
      "common_name": "Akasia Berduri",
      "scientific_name": "Acacia nilotica",
      "kingdom": "Plantae",
      "phylum": "Tracheophyta",
      "class": "Magnoliopsida",
      "order": "Fabales",
      "family": "Fabaceae",
      "genus": "Acacia",
      "species": "Acacia nilotica",
      "botanical_description": "...",
      "ecological_information": "...",
      "enviromental_impact": "...",
      "source_reference": "...",
      "image_path": "https://pub-xxx.r2.dev/plants/...",
      "image_reference": "...",
      "is_detectable": true
    }
  }
}
```

Kalau identification belum divalidasi ranger / `plant_id` masih NULL:
```json
"plant_match": { "plant_id": null, "message": "Plant belum ditambahkan atau belum divalidasi" }
```

| Skenario             | Expected                          |
| -------------------- | --------------------------------- |
| ID bukan angka       | `400 "Image ID tidak valid"`      |
| Image tidak ada      | `404 "Image tidak ditemukan"`     |

#### D2. List semua identifikasi (pagination + filter)

- **Method**: `GET`
- **URL**: `{{base_url}}/api/ai-identifications?page=1&limit=10`
- Query:
  - `page` — default 1
  - `limit` — default 10, max 100
  - `validated` — `true` (hanya yg sudah divalidasi ranger) / `false` (belum divalidasi). Omit = semua.
- **Expected** (`200 OK`):
```json
{
  "status": "success",
  "data": [
    {
      "image": { "image_id": 2, "file_name": "...", "latitude": "...", "..." : "..." },
      "identification": {
        "identification_id": 1,
        "confidence": "0.87",
        "ai_response": { "class": "Acacia nilotica", "confidence": 0.87 },
        "plant_valid": true,
        "ranger_id": 3,
        "ranger_username": "ranger_budi",
        "uploaded_by": 5,
        "uploader_username": "user_dewi",
        "bounding_box": [120, 80, 540, 460]
      },
      "plant_match": { "plant_id": 12, "common_name": "Akasia Berduri", "..." : "..." }
    }
  ],
  "pagination": { "page": 1, "limit": 10, "total": 25, "total_pages": 3 }
}
```

#### D3. Health check AI service (Python)

- **Method**: `GET`
- **URL**: `{{base_url}}/api/ai-service/health`
- **Expected sukses**: `200 OK` + `ai_service.status: "ok"`.
- **Python service mati**: `503 "AI service unavailable"`.

---

### E. Validate Identification (Ranger)

Flow review: AI deteksi → ranger cek → assign `plant_id` yang benar, atau reject report. Ranger juga bisa kirim `notes` (opsional, max 1000 char) sebagai catatan validasi.

- **Method**: `PUT`
- **URL**: `{{base_url}}/api/ai-detect/1/validate` (ganti `1` = `identification_id`)
- **Headers**: `Authorization: Bearer {{token}}`, `Content-Type: application/json`
- **Body** (raw → JSON) — kasus **valid** (assign plant):
```json
{
  "plant_id": 12,
  "plant_valid": true,
  "notes": "Foto jelas, cocok dengan ciri-ciri Acacia nilotica. Lokasi sesuai catatan survey 2024."
}
```
- **Body** — kasus **reject** report:
```json
{
  "plant_valid": false,
  "notes": "Foto blur, tidak bisa diidentifikasi."
}
```

> `notes` opsional di kedua kasus. Kosongkan (atau jangan kirim) kalau ranger tidak perlu menulis catatan.

- **Expected** (`200 OK`):
```json
{
  "status": "success",
  "message": "Identification berhasil divalidasi",
  "data": {
    "identification": {
      "identification_id": 1,
      "image_id": 2,
      "confidence": "0.87",
      "plant_valid": true,
      "ranger_id": 3,
      "ranger_username": "ranger_budi",
      "uploaded_by": 5,
      "uploader_username": "user_dewi",
      "notes": "Foto jelas, cocok dengan ciri-ciri Acacia nilotica...",
      "bounding_box": [120, 80, 540, 460]
    },
    "plant_match": { "plant_id": 12, "common_name": "Akasia Berduri", "..." : "..." }
  }
}
```

| Skenario                              | Expected                                                  |
| ------------------------------------- | --------------------------------------------------------- |
| Tanpa token                           | `401 "No token provided"`                                 |
| Token visitor                         | `403 "Access denied. Insufficient permissions."`          |
| `plant_valid: true` tanpa `plant_id`  | `400 "Field "plant_id" wajib diisi saat ..."`             |
| `plant_id` tidak ada di DB            | `404 "Plant dengan ID ... tidak ditemukan"`               |
| Identification tidak ada              | `404 "Identification tidak ditemukan"`                    |
| `notes` dikirim oleh admin (non-ranger)| `403 "Field "notes" hanya bisa diedit oleh ranger"`      |
| `notes` bukan string                  | `400 "Field "notes" harus berupa string"`                 |
| `notes` lebih dari 1000 karakter      | `400 "Field "notes" maksimal 1000 karakter"`              |

---

### F. Get Image / Statistik

#### F1. Detail image by ID

- **Method**: `GET`
- **URL**: `{{base_url}}/api/images/1`
- **Expected** (`200 OK`):
```json
{
  "status": "success",
  "data": {
    "id": 1, "file_name": "...", "file_size": 123456,
    "image_path": "https://pub-xxx.r2.dev/images/...",
    "latitude": "...", "longitude": "...",
    "uploaded_at": "..."
  }
}
```

#### F2. Statistik report image

- **Method**: `GET`
- **URL**: `{{base_url}}/api/images/stats`
- **Expected** (`200 OK`):
```json
{ "status": "success", "data": { "total_reports": 25, "affected_locations": 12 } }
```

---

### G. Plants CRUD (butuh JWT)

POST/PUT/DELETE `/api/plants` butuh JWT dengan role `admin` atau `ranger`. PUT `/api/plants/:id/detectable` hanya admin.

> **PENTING**: service ini TIDAK punya endpoint login. JWT didapat dari **auth-service** (`POST /api/auth/login`). Simpan ke env variable `{{token}}`.

#### G1. GET `/api/plants` — List (public)

- **Method**: `GET`
- **URL**: `{{base_url}}/api/plants?page=1&limit=10&search=mangga`
- **Expected** (`200 OK`): list plants + pagination. Setiap item include semua field taxonomy (kingdom, phylum, class, order, family, genus, species), `image_path`, `is_detectable`.

#### G2. GET `/api/plants/:id` — Detail (public)

- **Method**: `GET`
- **URL**: `{{base_url}}/api/plants/1`
- **Expected** (`200 OK`): full data 1 plant.

#### G3. POST `/api/plants` — Create (admin/ranger)

**SEMUA field text + file `reference_image` wajib.** `image_path` di DB akan diisi URL R2 hasil upload (otomatis). `uploaded_by` diisi id pembuat (dari JWT) otomatis.

> 📧 **Notifikasi admin**: kalau yang membuat spesies adalah **ranger**, semua **admin** otomatis diemail (lewat `services/emailService.js`). Best-effort & non-blocking — kegagalan/latency email **tidak** membatalkan create (response `201` tetap balik dulu). Kalau **admin** yang membuat, tidak ada email. Butuh `SMTP_*` + `APP_NAME` di `.env`; tanpa itu create tetap sukses, email cuma dilewati (tercatat di log).

- **Method**: `POST`
- **URL**: `{{base_url}}/api/plants`
- **Headers**: `Authorization: Bearer {{token}}`
- **Body**: pilih tab **form-data**

| Key                    | Type | Value                                  | maxLen |
| ---------------------- | ---- | -------------------------------------- | ------ |
| scientific_name        | Text | Mangifera indica                       | 100    |
| common_name            | Text | Mangga                                 | 100    |
| kingdom                | Text | Plantae                                | 1000   |
| phylum                 | Text | Tracheophyta                           | 100    |
| class                  | Text | Magnoliopsida                          | 100    |
| order                  | Text | Sapindales                             | 100    |
| family                 | Text | Anacardiaceae                          | 100    |
| genus                  | Text | Mangifera                              | 100    |
| species                | Text | Mangifera indica                       | 1000   |
| botanical_description  | Text | Pohon buah tropis berdaun lebar...     | 1000   |
| ecological_information | Text | Tumbuh di iklim tropis...              | 1000   |
| enviromental_impact    | Text | Penyerap karbon, habitat satwa...      | 1000   |
| source_reference       | Text | Plants of the World Online (POWO)      | 1000   |
| image_reference        | Text | Foto: Tim Survey TN Baluran 2024       | 1000   |
| is_detectable          | Text | `false`                                | optional, boolean |
| reference_image        | File | (pilih file gambar)                    | required |

- **Expected** (`201 Created`):
```json
{
  "status": "success",
  "message": "Tanaman berhasil ditambahkan",
  "data": {
    "id": 12,
    "scientific_name": "Mangifera indica",
    "common_name": "Mangga",
    "kingdom": "Plantae", "phylum": "Tracheophyta", "class": "Magnoliopsida",
    "order": "Sapindales", "family": "Anacardiaceae", "genus": "Mangifera",
    "species": "Mangifera indica",
    "botanical_description": "...", "ecological_information": "...",
    "enviromental_impact": "...", "source_reference": "...",
    "image_path": "https://pub-xxx.r2.dev/plants/1778490244971-...jpeg",
    "image_reference": "...",
    "is_detectable": false,
    "created_at": "...", "updated_at": "..."
  }
}
```

| Skenario                                  | Expected                                                   |
| ----------------------------------------- | ---------------------------------------------------------- |
| Tanpa `reference_image` (file)            | `400 "Field "reference_image" (file gambar) wajib ..."`    |
| Field text required ada yang kosong       | `400 "Validasi input gagal", errors: ["X wajib disediakan"]` |
| Field melebihi maxLen                     | `400 "X maksimal N karakter"`                              |
| Tanpa token                               | `401 "No token provided"`                                  |
| Token visitor                             | `403 "Access denied. Insufficient permissions."`           |

#### G4. PUT `/api/plants/:id` — Update partial (admin/ranger)

- **Method**: `PUT`
- **URL**: `{{base_url}}/api/plants/12`
- **Headers**: `Authorization: Bearer {{token}}`
- **Body**: **form-data**, isi hanya field yang mau diubah.

| Key             | Type | Value                              |
| --------------- | ---- | ---------------------------------- |
| common_name     | Text | Mangga Harum Manis                 |
| is_detectable   | Text | `true`                             |
| reference_image | File | (opsional — old image dihapus dari R2 otomatis) |

- **Expected** (`200 OK`): data ter-update.
- Body kosong total + tidak ada file → `400 "Tidak ada field yang dikirim untuk di-update"`.

#### G5. PUT `/api/plants/:id/detectable` — Toggle flag (admin only)

- **Method**: `PUT`
- **URL**: `{{base_url}}/api/plants/12/detectable`
- **Headers**: `Authorization: Bearer {{token}}`, `Content-Type: application/json`
- **Body** (raw → JSON):
```json
{ "is_detectable": true }
```
- **Expected** (`200 OK`):
```json
{
  "status": "success",
  "message": "Plant is_detectable di-set ke true",
  "data": { "id": 12, "common_name": "Mangga", "scientific_name": "Mangifera indica", "is_detectable": true, "updated_at": "..." }
}
```

| Skenario                          | Expected                                              |
| --------------------------------- | ----------------------------------------------------- |
| `is_detectable` bukan boolean     | `400 "Field "is_detectable" wajib boolean (true/false)"` |
| Token ranger (bukan admin)        | `403 "Access denied. Insufficient permissions."`      |

#### G6. DELETE `/api/plants/:id` — Hapus (admin/ranger)

Otomatis menghapus juga reference image dari R2 (best-effort).

- **Method**: `DELETE`
- **URL**: `{{base_url}}/api/plants/12`
- **Headers**: `Authorization: Bearer {{token}}`
- **Expected** (`200 OK`):
```json
{ "status": "success", "message": "Tanaman berhasil dihapus", "data": { "id": 12 } }
```

---

### H. Locations

> **Filter `species` (opsional)** di H1, H2, H3 — query param `species` (string).
> Match-nya **ILIKE** terhadap `common_name`, `scientific_name`, **dan** `species` di tabel `plants` (lewat `identifications.plant_id`). Substring matching (`%species%`), case-insensitive. Image hanya muncul kalau punya minimal 1 identification yang plant-nya match. Kosongkan = tanpa filter.
>
> Contoh: `?species=mangga`, `?species=Mangifera`, `?species=acacia`.

#### H1. List lokasi unik

- **Method**: `GET`
- **URL**: `{{base_url}}/api/locations?page=1&limit=20`
- **Query**:
  - `page` (default 1)
  - `limit` (default 20, max 100)
  - `species` (opsional) — filter species, contoh: `?species=acacia`
- **Expected** (`200 OK`) — tanpa filter:
```json
{
  "status": "success",
  "data": [
    { "latitude": "-8.28200000", "longitude": "114.45600000", "image_count": "5" },
    { "latitude": "-8.30100000", "longitude": "114.48700000", "image_count": "2" }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 12, "total_pages": 1 },
  "filter": null
}
```

- **Dengan filter species** — `GET /api/locations?species=acacia&page=1&limit=20`:
```json
{
  "status": "success",
  "data": [
    { "latitude": "-8.28200000", "longitude": "114.45600000", "image_count": "3" }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 1, "total_pages": 1 },
  "filter": { "species": "acacia" }
}
```
- `image_count` = jumlah image di lokasi itu yang **match species** (bukan total semua image di koordinat itu).
- `filter.species` echo-back nilai filter supaya client tahu request-nya difilter.

#### H2. Detail lokasi

- **Method**: `GET`
- **URL**: `{{base_url}}/api/locations/details?latitude=-8.282&longitude=114.456`
- **Query**:
  - `latitude` (required)
  - `longitude` (required)
  - `species` (opsional) — filter image di koordinat itu yang match species
- **Expected** (`200 OK`):
```json
{
  "status": "success",
  "location": { "latitude": -8.282, "longitude": 114.456 },
  "images": [ /* ... */ ],
  "total_images": 3,
  "filter": null
}
```
- **Dengan filter**: `GET /api/locations/details?latitude=-8.282&longitude=114.456&species=acacia`
- Tidak ada image di koordinat itu → `404 "Tidak ada gambar di lokasi tersebut"`.
- Tidak ada image yang match species di koordinat itu → `404 "Tidak ada gambar species "acacia" di lokasi tersebut"` (pesan menyebut species kalau filter aktif).

#### H3. Image dalam radius tertentu (Haversine)

- **Method**: `GET`
- **URL**: `{{base_url}}/api/locations/nearby?latitude=-8.282&longitude=114.456&radius=5`
- **Query**:
  - `latitude` (required), `longitude` (required)
  - `radius` (default 5 km, max 100 km)
  - `species` (opsional) — filter species
- **Expected** — `GET /api/locations/nearby?latitude=-8.282&longitude=114.456&radius=10&species=mangga`:
```json
{
  "status": "success",
  "center": { "latitude": -8.282, "longitude": 114.456 },
  "search_radius_km": 10,
  "images": [
    { "id": 7, "file_name": "...", "file_path": "https://pub-xxx.r2.dev/images/...",
      "latitude": "-8.28500000", "longitude": "114.45200000",
      "uploaded_at": "...", "distance": 0.42 }
  ],
  "total_images": 1,
  "filter": { "species": "mangga" }
}
```
- Setiap item ada field `distance` (km), urut dari yang paling dekat.

#### H4. Statistik lokasi

- **Method**: `GET`
- **URL**: `{{base_url}}/api/locations/stats`
- **Expected**: total locations, total images, bounding box (min/max lat/lon), rata-rata koordinat.
- *(Tidak ada filter `species` di endpoint ini — statistik agregat seluruh data.)*

---

## Catatan integrasi dengan auth-service

- `JWT_SECRET` di service ini **harus sama persis** dengan auth-service supaya token bisa diverifikasi.
- Auth middleware juga query tabel `users` dan `revoked_tokens` — pastikan kedua service connect ke database `TAMAN_BALURAN` yang sama.
- Endpoint login / register / forgot-password / logout **TIDAK ada di sini** — itu domain auth-service.
- File `password_reset_codes` di-create oleh migration ini (consolidated) supaya satu service bisa migrate database tanpa kebutuhan auth-service.

---

## Struktur Folder

```
upload-endpoint/
├── config/
│   ├── db.js              # pg Pool
│   └── env.js             # validate required env vars di startup
├── controllers/
│   ├── uploadController.js     # POST /upload, POST+DELETE /upload/r2, GET /images/:id, /images/stats
│   ├── aiDetectionController.js# POST /ai-detect, GET hasil, PUT /validate, health
│   ├── plantsController.js     # CRUD /plants + /detectable
│   └── locationController.js   # /locations endpoints
├── middlewares/
│   ├── uploadMiddleware.js     # multer memoryStorage + filter image
│   └── authMiddleware.js       # verifyToken, verifyTokenOptional, checkRole
├── services/
│   └── r2Service.js            # Cloudflare R2 (S3-compatible) upload/delete
├── routes/
│   └── uploadRoutes.js
├── utils/
│   ├── validators.js           # validateGeolocation
│   └── respond.js              # sendError helper
├── migrations/
│   └── 20250307120000-initial-schema.js  # consolidated (semua tabel + index)
├── server.js
├── package.json
├── database.js / database.json
└── .env.example
```
