const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { signToken } = require('../utils/auth');
const { queryOne, query } = require('../db/connection');
const { getSignedUploadUrl } = require('../utils/storage');

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function sanitizeUser(user) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    fullName: user.full_name,
    avatarUrl: user.avatar_url || null,
    isActive: !!user.is_active,
    createdAt: user.created_at
  };
}

async function signupLearner(req, res) {
  try {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || '');
    const fullName = String(req.body.fullName || '').trim();
    const avatarUrl = req.body.avatarUrl ? String(req.body.avatarUrl).trim() : null;

    if (!email || !password || !fullName) {
      return res.status(400).json({
        message: 'email, password and fullName are required'
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: 'password must be at least 8 characters'
      });
    }

    const existing = await queryOne(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      [email]
    );

    if (existing) {
      return res.status(409).json({
        message: 'email is already registered'
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const insertResult = await query(
      `INSERT INTO users (email, password_hash, full_name, role, avatar_url, is_active)
       VALUES (?, ?, ?, 'learner', ?, 1)`,
      [email, passwordHash, fullName, avatarUrl]
    );

    const user = await queryOne(
      `SELECT id, email, role, full_name, avatar_url, is_active, created_at
       FROM users WHERE id = ?`,
      [insertResult.insertId]
    );

    const token = signToken({
      sub: user.id,
      role: user.role,
      email: user.email
    });

    return res.status(201).json({
      message: 'learner account created',
      token,
      user: sanitizeUser(user)
    });
  } catch (error) {
    return res.status(500).json({
      message: 'failed to signup learner',
      error: error.message
    });
  }
}

async function login(req, res) {
  try {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({
        message: 'email and password are required'
      });
    }

    const user = await queryOne(
      `SELECT id, email, role, full_name, avatar_url, is_active, created_at, password_hash
       FROM users
       WHERE email = ?
       LIMIT 1`,
      [email]
    );

    if (!user || !user.password_hash) {
      return res.status(401).json({
        message: 'invalid credentials'
      });
    }

    if (!user.is_active) {
      return res.status(403).json({
        message: 'account is disabled'
      });
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({
        message: 'invalid credentials'
      });
    }

    const token = signToken({
      sub: user.id,
      role: user.role,
      email: user.email
    });

    return res.status(200).json({
      message: 'login successful',
      token,
      user: sanitizeUser(user)
    });
  } catch (error) {
    return res.status(500).json({
      message: 'failed to login',
      error: error.message
    });
  }
}

async function me(req, res) {
  try {
    const user = await queryOne(
      `SELECT id, email, role, full_name, avatar_url, is_active, created_at
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [req.user.id]
    );

    if (!user) {
      return res.status(404).json({
        message: 'user not found'
      });
    }

    return res.status(200).json({
      user: sanitizeUser(user)
    });
  } catch (error) {
    return res.status(500).json({
      message: 'failed to fetch profile',
      error: error.message
    });
  }
}

async function updateAvatar(req, res) {
  try {
    const avatarUrl = String(req.body.avatarUrl || '').trim();
    if (!avatarUrl) {
      return res.status(400).json({
        message: 'avatarUrl is required'
      });
    }

    await query(
      'UPDATE users SET avatar_url = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [avatarUrl, req.user.id]
    );

    const user = await queryOne(
      `SELECT id, email, role, full_name, avatar_url, is_active, created_at
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [req.user.id]
    );

    return res.status(200).json({
      message: 'avatar updated',
      user: sanitizeUser(user)
    });
  } catch (error) {
    return res.status(500).json({
      message: 'failed to update avatar',
      error: error.message
    });
  }
}

async function createAvatarUploadUrl(req, res) {
  try {
    const fileName = String(req.body.fileName || '').trim();
    const contentType = String(req.body.contentType || '').trim();

    if (!fileName || !contentType) {
      return res.status(400).json({
        message: 'fileName and contentType are required'
      });
    }

    const extension = fileName.includes('.') ? fileName.split('.').pop() : 'bin';
    const key = 'avatars/' + req.user.id + '/' + Date.now() + '-' + crypto.randomUUID() + '.' + extension;

    const signed = await getSignedUploadUrl({
      key,
      contentType
    });

    return res.status(200).json({
      key,
      uploadUrl: signed.uploadUrl,
      publicUrl: signed.publicUrl,
      expiresInSeconds: signed.expiresInSeconds
    });
  } catch (error) {
    return res.status(500).json({
      message: 'failed to create signed upload url',
      error: error.message
    });
  }
}

module.exports = {
  signupLearner,
  login,
  me,
  updateAvatar,
  createAvatarUploadUrl
};
