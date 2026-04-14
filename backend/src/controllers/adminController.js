const db = require('../db/connection');

function sanitizeUserRow(row) {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    avatarUrl: row.avatar_url,
    isActive: !!row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function sanitizeCourseRow(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    teacherId: row.teacher_id,
    teacherName: row.teacher_name || null,
    bannerUrl: row.banner_url,
    isPublished: !!row.is_published,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

exports.listUsers = async function listUsers(req, res) {
  try {
    const role = req.query.role;
    const search = req.query.search;
    const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);

    const where = [];
    const values = [];

    if (role) {
      where.push('u.role = ?');
      values.push(role);
    }

    if (search) {
      where.push('(u.email LIKE ? OR u.full_name LIKE ?)');
      values.push('%' + search + '%', '%' + search + '%');
    }

    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';

    const countSql = 'SELECT COUNT(*) AS total FROM users u ' + whereSql;
    const [countRows] = await db.query(countSql, values);

    const sql =
      'SELECT u.id, u.email, u.full_name, u.role, u.avatar_url, u.is_active, u.created_at, u.updated_at ' +
      'FROM users u ' +
      whereSql +
      ' ORDER BY u.created_at DESC LIMIT ? OFFSET ?';

    const [rows] = await db.query(sql, values.concat([limit, offset]));

    res.json({
      success: true,
      data: rows.map(sanitizeUserRow),
      pagination: {
        total: countRows[0] ? countRows[0].total : 0,
        limit: limit,
        offset: offset
      }
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Failed to list users',
      error: err.message
    });
  }
};

exports.getUserById = async function getUserById(req, res) {
  try {
    const userId = parseInt(req.params.userId, 10);
    if (!userId) {
      return res.status(400).json({ success: false, message: 'Invalid userId' });
    }

    const [rows] = await db.query(
      'SELECT id, email, full_name, role, avatar_url, is_active, created_at, updated_at FROM users WHERE id = ?',
      [userId]
    );

    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    return res.json({
      success: true,
      data: sanitizeUserRow(rows[0])
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch user',
      error: err.message
    });
  }
};

exports.updateUserStatus = async function updateUserStatus(req, res) {
  try {
    const userId = parseInt(req.params.userId, 10);
    const isActive = req.body && req.body.isActive;

    if (!userId || typeof isActive !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: 'userId and boolean isActive are required'
      });
    }

    const [userRows] = await db.query('SELECT id, role FROM users WHERE id = ?', [userId]);
    if (!userRows.length) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (req.user && req.user.id === userId && isActive === false) {
      return res.status(400).json({
        success: false,
        message: 'Admin cannot deactivate own account'
      });
    }

    await db.query(
      'UPDATE users SET is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [isActive ? 1 : 0, userId]
    );

    return res.json({
      success: true,
      message: 'User status updated'
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Failed to update user status',
      error: err.message
    });
  }
};

exports.deleteUser = async function deleteUser(req, res) {
  const conn = await db.getConnection();
  try {
    const userId = parseInt(req.params.userId, 10);
    if (!userId) {
      conn.release();
      return res.status(400).json({ success: false, message: 'Invalid userId' });
    }

    if (req.user && req.user.id === userId) {
      conn.release();
      return res.status(400).json({
        success: false,
        message: 'Admin cannot delete own account'
      });
    }

    await conn.beginTransaction();

    const [uRows] = await conn.query('SELECT id, role FROM users WHERE id = ?', [userId]);
    if (!uRows.length) {
      await conn.rollback();
      conn.release();
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    await conn.query('DELETE FROM users WHERE id = ?', [userId]);

    await conn.commit();
    conn.release();

    return res.json({
      success: true,
      message: 'User deleted'
    });
  } catch (err) {
    try {
      await conn.rollback();
    } catch (e) {}
    conn.release();
    return res.status(500).json({
      success: false,
      message: 'Failed to delete user',
      error: err.message
    });
  }
};

exports.createStaffAccount = async function createStaffAccount(req, res) {
  try {
    const email = req.body && req.body.email ? String(req.body.email).trim().toLowerCase() : '';
    const passwordHash = req.body && req.body.passwordHash ? String(req.body.passwordHash) : '';
    const fullName = req.body && req.body.fullName ? String(req.body.fullName).trim() : '';
    const role = req.body && req.body.role ? String(req.body.role).trim().toLowerCase() : '';

    if (!email || !passwordHash || !fullName || !role) {
      return res.status(400).json({
        success: false,
        message: 'email, passwordHash, fullName and role are required'
      });
    }

    if (role !== 'teacher' && role !== 'admin') {
      return res.status(400).json({
        success: false,
        message: 'role must be teacher or admin'
      });
    }

    const [existing] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length) {
      return res.status(409).json({
        success: false,
        message: 'Email already in use'
      });
    }

    const [result] = await db.query(
      'INSERT INTO users (email, password_hash, full_name, role, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)',
      [email, passwordHash, fullName, role]
    );

    const [rows] = await db.query(
      'SELECT id, email, full_name, role, avatar_url, is_active, created_at, updated_at FROM users WHERE id = ?',
      [result.insertId]
    );

    return res.status(201).json({
      success: true,
      message: 'Staff account created',
      data: rows.length ? sanitizeUserRow(rows[0]) : null
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Failed to create staff account',
      error: err.message
    });
  }
};

exports.listCourses = async function listCourses(req, res) {
  try {
    const status = req.query.status;
    const teacherId = parseInt(req.query.teacherId, 10);
    const search = req.query.search;
    const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);

    const where = [];
    const values = [];

    if (status === 'published') {
      where.push('c.is_published = 1');
    } else if (status === 'draft') {
      where.push('c.is_published = 0');
    }

    if (teacherId) {
      where.push('c.teacher_id = ?');
      values.push(teacherId);
    }

    if (search) {
      where.push('(c.title LIKE ? OR c.description LIKE ?)');
      values.push('%' + search + '%', '%' + search + '%');
    }

    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';

    const countSql = 'SELECT COUNT(*) AS total FROM courses c ' + whereSql;
    const [countRows] = await db.query(countSql, values);

    const sql =
      'SELECT c.id, c.title, c.description, c.teacher_id, c.banner_url, c.is_published, c.created_at, c.updated_at, u.full_name AS teacher_name ' +
      'FROM courses c ' +
      'LEFT JOIN users u ON u.id = c.teacher_id ' +
      whereSql +
      ' ORDER BY c.created_at DESC LIMIT ? OFFSET ?';

    const [rows] = await db.query(sql, values.concat([limit, offset]));

    return res.json({
      success: true,
      data: rows.map(sanitizeCourseRow),
      pagination: {
        total: countRows[0] ? countRows[0].total : 0,
        limit: limit,
        offset: offset
      }
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Failed to list courses',
      error: err.message
    });
  }
};

exports.getCourseById = async function getCourseById(req, res) {
  try {
    const courseId = parseInt(req.params.courseId, 10);
    if (!courseId) {
      return res.status(400).json({ success: false, message: 'Invalid courseId' });
    }

    const [rows] = await db.query(
      'SELECT c.id, c.title, c.description, c.teacher_id, c.banner_url, c.is_published, c.created_at, c.updated_at, u.full_name AS teacher_name ' +
        'FROM courses c LEFT JOIN users u ON u.id = c.teacher_id WHERE c.id = ?',
      [courseId]
    );

    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    return res.json({
      success: true,
      data: sanitizeCourseRow(rows[0])
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch course',
      error: err.message
    });
  }
};

exports.deleteCourse = async function deleteCourse(req, res) {
  const conn = await db.getConnection();
  try {
    const courseId = parseInt(req.params.courseId, 10);
    if (!courseId) {
      conn.release();
      return res.status(400).json({ success: false, message: 'Invalid courseId' });
    }

    await conn.beginTransaction();

    const [courseRows] = await conn.query('SELECT id FROM courses WHERE id = ?', [courseId]);
    if (!courseRows.length) {
      await conn.rollback();
      conn.release();
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    await conn.query('DELETE FROM courses WHERE id = ?', [courseId]);

    await conn.commit();
    conn.release();

    return res.json({
      success: true,
      message: 'Course deleted'
    });
  } catch (err) {
    try {
      await conn.rollback();
    } catch (e) {}
    conn.release();
    return res.status(500).json({
      success: false,
      message: 'Failed to delete course',
      error: err.message
    });
  }
};
