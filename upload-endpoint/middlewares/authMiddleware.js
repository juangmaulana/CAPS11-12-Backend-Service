const jwt = require('jsonwebtoken');
const pool = require('../config/db');

// Middleware untuk verifikasi JWT token + cek blocklist (revoked_tokens)
const verifyToken = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1]; // Extract token dari "Bearer <token>"

  if (!token) {
    return res.status(401).json({
      status: 'error',
      message: 'No token provided'
    });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({
      status: 'error',
      message: 'Invalid token'
    });
  }

  try {
    // Cek blocklist (logout per-token) + password_changed_at (global revoke setelah reset password)
    const result = await pool.query(
      `SELECT
         EXISTS(SELECT 1 FROM revoked_tokens WHERE jti = $1) AS jti_revoked,
         (SELECT password_changed_at FROM users WHERE id = $2) AS pwd_changed_at`,
      // auth-service signs the user id as `sub` (string); the legacy monolith
      // used `id`. Accept either so tokens from either issuer resolve correctly.
      [decoded.jti || '', decoded.sub ?? decoded.id]
    );

    const { jti_revoked, pwd_changed_at } = result.rows[0];

    if (jti_revoked) {
      return res.status(401).json({
        status: 'error',
        message: 'Token has been revoked. Please login again.'
      });
    }

    if (pwd_changed_at && decoded.iat) {
      const pwdChangedAtSec = Math.floor(new Date(pwd_changed_at).getTime() / 1000);
      if (decoded.iat < pwdChangedAtSec) {
        return res.status(401).json({
          status: 'error',
          message: 'Password telah diubah. Silakan login ulang.'
        });
      }
    }
  } catch (err) {
    console.error('[verifyToken] blocklist check failed:', err.message);
    return res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }

  req.userId = decoded.sub ?? decoded.id;
  req.userRole = decoded.role;
  req.tokenJti = decoded.jti;
  req.tokenExp = decoded.exp;
  next();
};

// Middleware optional auth:
//   - Tanpa header Authorization -> lewat sbg guest (req.userId tetap undefined).
//   - Token valid -> populate req.userId seperti verifyToken biasa.
//   - Token ada tapi invalid/revoked -> 401 (jangan diam-diam, biar client tahu).
// Dipakai utk endpoint yg boleh diakses guest TAPI ingin tahu user kalau login.
const verifyTokenOptional = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header) return next(); // guest, lanjut tanpa req.userId

  const token = header.split(' ')[1];
  if (!token) return next(); // header aneh, treat as guest

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({
      status: 'error',
      message: 'Invalid token'
    });
  }

  try {
    const result = await pool.query(
      `SELECT
         EXISTS(SELECT 1 FROM revoked_tokens WHERE jti = $1) AS jti_revoked,
         (SELECT password_changed_at FROM users WHERE id = $2) AS pwd_changed_at`,
      // auth-service signs the user id as `sub` (string); the legacy monolith
      // used `id`. Accept either so tokens from either issuer resolve correctly.
      [decoded.jti || '', decoded.sub ?? decoded.id]
    );

    const { jti_revoked, pwd_changed_at } = result.rows[0];

    if (jti_revoked) {
      return res.status(401).json({
        status: 'error',
        message: 'Token has been revoked. Please login again.'
      });
    }

    if (pwd_changed_at && decoded.iat) {
      const pwdChangedAtSec = Math.floor(new Date(pwd_changed_at).getTime() / 1000);
      if (decoded.iat < pwdChangedAtSec) {
        return res.status(401).json({
          status: 'error',
          message: 'Password telah diubah. Silakan login ulang.'
        });
      }
    }
  } catch (err) {
    console.error('[verifyTokenOptional] blocklist check failed:', err.message);
    return res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }

  req.userId = decoded.sub ?? decoded.id;
  req.userRole = decoded.role;
  req.tokenJti = decoded.jti;
  req.tokenExp = decoded.exp;
  next();
};

// Middleware untuk check role
const checkRole = (allowedRoles) => {
  return (req, res, next) => {
    console.log('[checkRole] req.userRole:', JSON.stringify(req.userRole), '| allowed:', JSON.stringify(allowedRoles));
    if (!allowedRoles.includes(req.userRole)) {
      return res.status(403).json({
        status: 'error',
        message: 'Access denied. Insufficient permissions.'
      });
    }
    next();
  };
};

module.exports = {
  verifyToken,
  verifyTokenOptional,
  checkRole
};
