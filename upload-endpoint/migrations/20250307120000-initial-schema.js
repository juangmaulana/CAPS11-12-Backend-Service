'use strict';

// Consolidated initial schema — semua tabel, default data, & index dalam 1 migration.
// Sebelumnya schema ini dibangun via beberapa migration (initial-schema, add-elevation,
// add-admin-role, add-revoked-tokens, add-password-reset, add-performance-indexes,
// drop-uploaded-by-from-images, add-validation-fields-to-identifications,
// add-is-detectable-to-plants, add-taxonomy-fields-to-plants). Sudah digabung supaya
// rapi — jalankan `npm run db:migrate:fresh` di DB existing untuk re-create dari nol.

exports.up = async (db) => {
  // ============== TABLES ==============

  // 1. roles
  await db.runSql(`
    CREATE TABLE roles (
      id SERIAL PRIMARY KEY,
      name VARCHAR(50) NOT NULL UNIQUE,
      description TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  // 2. users
  //    Shared with auth-service (same TAMAN_BALURAN database). Column names MUST
  //    match what auth-service reads/writes: `name`, `password_hash`,
  //    `last_login_at`. `password_changed_at` is kept for upload-endpoint's
  //    authMiddleware global-revoke check (auth-service ignores it).
  await db.runSql(`
    CREATE TABLE users (
      id SERIAL PRIMARY KEY,
      role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(100) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      last_login_at TIMESTAMP,
      password_changed_at TIMESTAMP DEFAULT NOW(),  -- upload-endpoint global JWT revoke check
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  // 3. images
  await db.runSql(`
    CREATE TABLE images (
      id SERIAL PRIMARY KEY,
      file_name VARCHAR(255) NOT NULL,
      file_size INTEGER NOT NULL,
      image_path VARCHAR(500) NOT NULL,
      latitude DECIMAL(10,8),
      longitude DECIMAL(11,8),
      elevation DECIMAL(8,2),
      uploaded_at TIMESTAMP DEFAULT NOW()
    );
  `);

  // 4. plants
  //    Catatan: "order" adalah SQL reserved word -> harus diquote di setiap query.
  //    Schema mirroring target ER (semua field NOT NULL).
  await db.runSql(`
    CREATE TABLE plants (
      id SERIAL PRIMARY KEY,
      scientific_name VARCHAR(100) NOT NULL,
      common_name VARCHAR(100) NOT NULL,
      kingdom VARCHAR(1000) NOT NULL,
      phylum VARCHAR(100) NOT NULL,
      class VARCHAR(100) NOT NULL,
      "order" VARCHAR(100) NOT NULL,
      family VARCHAR(100) NOT NULL,
      genus VARCHAR(100) NOT NULL,
      species VARCHAR(1000) NOT NULL,
      botanical_description VARCHAR(1000) NOT NULL,
      ecological_information VARCHAR(1000) NOT NULL,
      enviromental_impact VARCHAR(1000) NOT NULL,
      source_reference VARCHAR(1000) NOT NULL,
      image_path VARCHAR(1000) NOT NULL,
      image_reference VARCHAR(1000) NOT NULL,
      is_detectable BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `);

  // 5. identifications
  await db.runSql(`
    CREATE TABLE identifications (
      id SERIAL PRIMARY KEY,
      image_id INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
      plant_id INTEGER REFERENCES plants(id) ON DELETE SET NULL,
      confidence DECIMAL(3,2) NOT NULL,
      identified_at TIMESTAMP DEFAULT NOW(),
      ai_response TEXT,
      is_success BOOLEAN DEFAULT TRUE,
      plant_valid BOOLEAN,
      ranger_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL
    );
  `);

  // 6. revoked_tokens (JWT blocklist per-token via jti)
  await db.runSql(`
    CREATE TABLE revoked_tokens (
      jti VARCHAR(64) PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      expires_at TIMESTAMP NOT NULL,
      revoked_at TIMESTAMP DEFAULT NOW()
    );
  `);

  // 7. password_reset_codes (OTP-based password reset)
  await db.runSql(`
    CREATE TABLE password_reset_codes (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code_hash VARCHAR(255) NOT NULL,
      expires_at TIMESTAMP NOT NULL,
      used_at TIMESTAMP,
      attempts INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  // ============== DEFAULT DATA ==============

  await db.runSql(`
    INSERT INTO roles (name, description) VALUES
      ('visitor', 'User biasa - bisa upload dan identifikasi tanaman'),
      ('ranger',  'Petugas ranger - bisa upload tanaman baru ke database'),
      ('admin',   'Administrator - kelola user, assign role, dan CRUD plants')
    ON CONFLICT (name) DO NOTHING;
  `);

  // ============== INDEXES ==============

  // users: email lookup on every login
  await db.runSql('CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);');

  // users: role join (auth-service joins roles on every user fetch / admin list)
  await db.runSql('CREATE INDEX IF NOT EXISTS idx_users_role_id ON users(role_id);');

  // images: bounding-box / proximity filtering on (latitude, longitude)
  await db.runSql(`
    CREATE INDEX IF NOT EXISTS idx_images_lat_lon
      ON images(latitude, longitude)
      WHERE latitude IS NOT NULL AND longitude IS NOT NULL;
  `);

  // identifications: join key from images
  await db.runSql('CREATE INDEX IF NOT EXISTS idx_identifications_image_id ON identifications(image_id);');

  // plants: search on common_name / scientific_name
  await db.runSql('CREATE INDEX IF NOT EXISTS idx_plants_common_name ON plants(common_name);');
  await db.runSql('CREATE INDEX IF NOT EXISTS idx_plants_scientific_name ON plants(scientific_name);');

  // revoked_tokens: cleanup script (DELETE WHERE expires_at < NOW())
  await db.runSql('CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires_at ON revoked_tokens(expires_at);');

  // password_reset_codes: lookup OTP aktif per user (partial index)
  await db.runSql(`
    CREATE INDEX IF NOT EXISTS idx_reset_codes_user_active
      ON password_reset_codes(user_id)
      WHERE used_at IS NULL;
  `);
};

exports.down = async (db) => {
  // Urutan reverse dari CREATE (perhatikan FK).
  await db.runSql('DROP TABLE IF EXISTS password_reset_codes CASCADE;');
  await db.runSql('DROP TABLE IF EXISTS revoked_tokens CASCADE;');
  await db.runSql('DROP TABLE IF EXISTS identifications CASCADE;');
  await db.runSql('DROP TABLE IF EXISTS plants CASCADE;');
  await db.runSql('DROP TABLE IF EXISTS images CASCADE;');
  await db.runSql('DROP TABLE IF EXISTS users CASCADE;');
  await db.runSql('DROP TABLE IF EXISTS roles CASCADE;');
};
