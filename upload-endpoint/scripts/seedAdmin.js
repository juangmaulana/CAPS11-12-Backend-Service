/**
 * Seed the first admin user from .env credentials.
 *
 * Usage: npm run seed:admin
 *
 * Required env vars: ADMIN_EMAIL, ADMIN_USERNAME, ADMIN_PASSWORD
 * Optional:          BCRYPT_ROUNDS (default 10)
 *
 * The `users` table is shared with auth-service, so this writes the same
 * columns auth-service uses (`name`, `password_hash`) and hashes with bcryptjs
 * (rounds 10 by default) — the produced hash is verified by auth-service's
 * login (bcrypt.compare). Self-registration cannot create admins, so this
 * script is the supported way to provision the first admin.
 *
 * Behavior:
 *   - If user with ADMIN_EMAIL doesn't exist → create with admin role
 *   - If user exists but role != admin → promote to admin
 *   - If user exists and already admin → no-op
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../config/db');

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL;
  const name = process.env.ADMIN_USERNAME;
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !name || !password) {
    console.error('[seed:admin] Missing ADMIN_EMAIL / ADMIN_USERNAME / ADMIN_PASSWORD in .env');
    process.exit(1);
  }
  if (password.length < 8) {
    console.error('[seed:admin] ADMIN_PASSWORD must be at least 8 characters');
    process.exit(1);
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const roleResult = await client.query("SELECT id FROM roles WHERE name = 'admin'");
    if (roleResult.rows.length === 0) {
      throw new Error("Role 'admin' not found. Run `npm run db:migrate` first.");
    }
    const adminRoleId = roleResult.rows[0].id;

    const existing = await client.query(
      'SELECT id, role_id FROM users WHERE email = $1',
      [email]
    );

    if (existing.rows.length === 0) {
      const rounds = parseInt(process.env.BCRYPT_ROUNDS, 10) || 10;
      const passwordHash = await bcrypt.hash(password, rounds);
      await client.query(
        `INSERT INTO users (name, email, password_hash, role_id)
         VALUES ($1, $2, $3, $4)`,
        [name, email, passwordHash, adminRoleId]
      );
      console.log(`[seed:admin] Created admin user: ${email}`);
    } else if (existing.rows[0].role_id !== adminRoleId) {
      await client.query(
        'UPDATE users SET role_id = $1, updated_at = NOW() WHERE id = $2',
        [adminRoleId, existing.rows[0].id]
      );
      console.log(`[seed:admin] Promoted existing user to admin: ${email}`);
    } else {
      console.log(`[seed:admin] User ${email} is already admin — no changes`);
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[seed:admin] Failed:', err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

seedAdmin();
