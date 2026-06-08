'use strict';

// Tambah kolom `notes` ke tabel identifications.
// - OPSIONAL (nullable, tanpa default) — boleh kosong.
// - Secara aturan aplikasi HANYA boleh diisi/diubah oleh ranger (enforced di
//   controller validateIdentification, lihat aiDetectionController.js).
// Migration additif & non-destruktif.

exports.up = async (db) => {
  await db.runSql(`
    ALTER TABLE identifications
      ADD COLUMN IF NOT EXISTS notes TEXT;
  `);
};

exports.down = async (db) => {
  await db.runSql('ALTER TABLE identifications DROP COLUMN IF EXISTS notes;');
};
