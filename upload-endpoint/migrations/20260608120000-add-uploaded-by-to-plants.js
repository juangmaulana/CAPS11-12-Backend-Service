'use strict';

// Tambah kolom `uploaded_by` ke tabel plants.
// - Mencatat user (ranger/admin) yang menambahkan spesies — diisi dari JWT (req.userId).
// - Nullable + ON DELETE SET NULL: kalau user dihapus, baris plant tetap ada.
// - Dipakai untuk fitur notifikasi: admin diemail saat *ranger* menambah spesies baru.
// Migration additif & non-destruktif (selaras dgn add-notes / add-bounding-box).

exports.up = async (db) => {
  await db.runSql(`
    ALTER TABLE plants
      ADD COLUMN IF NOT EXISTS uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
  `);
};

exports.down = async (db) => {
  await db.runSql('ALTER TABLE plants DROP COLUMN IF EXISTS uploaded_by;');
};
