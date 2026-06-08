'use strict';

// Tambah kolom `bounding_box` ke tabel identifications.
// - OPSIONAL (nullable, tanpa default) — boleh kosong kalau AI gagal/tidak detect apa-apa.
// - Tipe JSONB supaya bisa simpan struktur apapun yang AI keluarkan
//   (array [x1,y1,x2,y2], object {x_min,y_min,x_max,y_max}, dll).
// - Driver `pg` otomatis stringify saat insert & auto-deserialize jadi JS object/array saat read.
// - Diisi otomatis oleh controller uploadImageWithDetection dari topDetection.bounding_box.
// Migration additif & non-destruktif.

exports.up = async (db) => {
  await db.runSql(`
    ALTER TABLE identifications
      ADD COLUMN IF NOT EXISTS bounding_box JSONB;
  `);
};

exports.down = async (db) => {
  await db.runSql('ALTER TABLE identifications DROP COLUMN IF EXISTS bounding_box;');
};
