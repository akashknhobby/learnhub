const db = require('../db/connection');

function handleError(res, error) {
  console.error(error);
  return res.status(500).json({ message: 'Internal server error' });
}

function parsePositiveInt(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

exports.getMyCourses = async function getMyCourses(req, res) {
  try {
    const teacherId = req.user.id;

    const [rows] = await db.query(
      `
      SELECT
        c.id,
        c.title,
        c.description,
        c.category,
        c.level,
        c.banner_url AS bannerUrl,
        c.status,
        c.created_at AS createdAt,
        c.updated_at AS updatedAt,
        (
          SELECT COUNT(*)
          FROM lessons l
          WHERE l.course_id = c.id
        ) AS lessonCount,
        (
          SELECT COUNT(*)
          FROM enrollments e
          WHERE e.course_id = c.id
        ) AS enrollmentCount
      FROM courses c
      WHERE c.teacher_id = ?
      ORDER BY c.created_at DESC
      `,
      [teacherId]
    );

    return res.status(200).json({ courses: rows });
  } catch (error) {
    return handleError(res, error);
  }
};

exports.getMyCourseById = async function getMyCourseById(req, res) {
  try {
    const teacherId = req.user.id;
    const courseId = parsePositiveInt(req.params.courseId);

    if (!courseId) {
      return res.status(400).json({ message: 'Invalid courseId' });
    }

    const [courses] = await db.query(
      `
      SELECT
        c.id,
        c.title,
        c.description,
        c.category,
        c.level,
        c.banner_url AS bannerUrl,
        c.status,
        c.created_at AS createdAt,
        c.updated_at AS updatedAt
      FROM courses c
      WHERE c.id = ? AND c.teacher_id = ?
      LIMIT 1
      `,
      [courseId, teacherId]
    );

    if (!courses.length) {
      return res.status(404).json({ message: 'Course not found' });
    }

    const [lessons] = await db.query(
      `
      SELECT
        l.id,
        l.title,
        l.content_type AS contentType,
        l.content_url AS contentUrl,
        l.duration_minutes AS durationMinutes,
        l.position,
        l.created_at AS createdAt,
        l.updated_at AS updatedAt
      FROM lessons l
      WHERE l.course_id = ?
      ORDER BY l.position ASC, l.id ASC
      `,
      [courseId]
    );

    return res.status(200).json({
      course: courses[0],
      lessons
    });
  } catch (error) {
    return handleError(res, error);
  }
};

exports.createCourse = async function createCourse(req, res) {
  try {
    const teacherId = req.user.id;
    const { title, description, category, level, bannerUrl } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'title is required' });
    }

    const [result] = await db.query(
      `
      INSERT INTO courses
      (teacher_id, title, description, category, level, banner_url, status)
      VALUES (?, ?, ?, ?, ?, ?, 'draft')
      `,
      [
        teacherId,
        String(title).trim(),
        description ? String(description).trim() : null,
        category ? String(category).trim() : null,
        level ? String(level).trim() : null,
        bannerUrl ? String(bannerUrl).trim() : null
      ]
    );

    const [rows] = await db.query(
      `
      SELECT
        id,
        teacher_id AS teacherId,
        title,
        description,
        category,
        level,
        banner_url AS bannerUrl,
        status,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM courses
      WHERE id = ?
      `,
      [result.insertId]
    );

    return res.status(201).json({
      message: 'Course created',
      course: rows[0]
    });
  } catch (error) {
    return handleError(res, error);
  }
};

exports.updateCourse = async function updateCourse(req, res) {
  try {
    const teacherId = req.user.id;
    const courseId = parsePositiveInt(req.params.courseId);

    if (!courseId) {
      return res.status(400).json({ message: 'Invalid courseId' });
    }

    const [existing] = await db.query(
      'SELECT id FROM courses WHERE id = ? AND teacher_id = ? LIMIT 1',
      [courseId, teacherId]
    );

    if (!existing.length) {
      return res.status(404).json({ message: 'Course not found' });
    }

    const allowed = ['title', 'description', 'category', 'level', 'bannerUrl', 'status'];
    const updates = [];
    const values = [];

    allowed.forEach(function (field) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        if (field === 'bannerUrl') {
          updates.push('banner_url = ?');
          values.push(req.body[field] ? String(req.body[field]).trim() : null);
        } else {
          updates.push(`${field} = ?`);
          values.push(req.body[field] !== null ? String(req.body[field]).trim() : null);
        }
      }
    });

    if (!updates.length) {
      return res.status(400).json({ message: 'No valid fields provided' });
    }

    updates.push('updated_at = NOW()');
    values.push(courseId, teacherId);

    await db.query(
      `
      UPDATE courses
      SET ${updates.join(', ')}
      WHERE id = ? AND teacher_id = ?
      `,
      values
    );

    const [rows] = await db.query(
      `
      SELECT
        id,
        teacher_id AS teacherId,
        title,
        description,
        category,
        level,
        banner_url AS bannerUrl,
        status,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM courses
      WHERE id = ?
      `,
      [courseId]
    );

    return res.status(200).json({
      message: 'Course updated',
      course: rows[0]
    });
  } catch (error) {
    return handleError(res, error);
  }
};

exports.deleteCourse = async function deleteCourse(req, res) {
  try {
    const teacherId = req.user.id;
    const courseId = parsePositiveInt(req.params.courseId);

    if (!courseId) {
      return res.status(400).json({ message: 'Invalid courseId' });
    }

    const [result] = await db.query(
      `
      DELETE FROM courses
      WHERE id = ? AND teacher_id = ?
      `,
      [courseId, teacherId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Course not found' });
    }

    return res.status(200).json({ message: 'Course deleted' });
  } catch (error) {
    return handleError(res, error);
  }
};

exports.addLesson = async function addLesson(req, res) {
  try {
    const teacherId = req.user.id;
    const courseId = parsePositiveInt(req.params.courseId);
    const { title, contentType, contentUrl, durationMinutes, position } = req.body;

    if (!courseId) {
      return res.status(400).json({ message: 'Invalid courseId' });
    }
    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'title is required' });
    }
    if (!contentType || !String(contentType).trim()) {
      return res.status(400).json({ message: 'contentType is required' });
    }

    const [courseRows] = await db.query(
      'SELECT id FROM courses WHERE id = ? AND teacher_id = ? LIMIT 1',
      [courseId, teacherId]
    );

    if (!courseRows.length) {
      return res.status(404).json({ message: 'Course not found' });
    }

    let finalPosition = parsePositiveInt(position);
    if (!finalPosition) {
      const [positionRows] = await db.query(
        'SELECT COALESCE(MAX(position), 0) + 1 AS nextPosition FROM lessons WHERE course_id = ?',
        [courseId]
      );
      finalPosition = positionRows[0].nextPosition;
    }

    const [result] = await db.query(
      `
      INSERT INTO lessons
      (course_id, title, content_type, content_url, duration_minutes, position)
      VALUES (?, ?, ?, ?, ?, ?)
      `,
      [
        courseId,
        String(title).trim(),
        String(contentType).trim(),
        contentUrl ? String(contentUrl).trim() : null,
        durationMinutes ? Number(durationMinutes) : null,
        finalPosition
      ]
    );

    const [rows] = await db.query(
      `
      SELECT
        id,
        course_id AS courseId,
        title,
        content_type AS contentType,
        content_url AS contentUrl,
        duration_minutes AS durationMinutes,
        position,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM lessons
      WHERE id = ?
      `,
      [result.insertId]
    );

    return res.status(201).json({
      message: 'Lesson added',
      lesson: rows[0]
    });
  } catch (error) {
    return handleError(res, error);
  }
};

exports.updateLesson = async function updateLesson(req, res) {
  try {
    const teacherId = req.user.id;
    const courseId = parsePositiveInt(req.params.courseId);
    const lessonId = parsePositiveInt(req.params.lessonId);

    if (!courseId || !lessonId) {
      return res.status(400).json({ message: 'Invalid courseId or lessonId' });
    }

    const [ownership] = await db.query(
      `
      SELECT l.id
      FROM lessons l
      INNER JOIN courses c ON c.id = l.course_id
      WHERE l.id = ? AND l.course_id = ? AND c.teacher_id = ?
      LIMIT 1
      `,
      [lessonId, courseId, teacherId]
    );

    if (!ownership.length) {
      return res.status(404).json({ message: 'Lesson not found' });
    }

    const map = {
      title: 'title',
      contentType: 'content_type',
      contentUrl: 'content_url',
      durationMinutes: 'duration_minutes',
      position: 'position'
    };

    const updates = [];
    const values = [];

    Object.keys(map).forEach(function (key) {
      if (Object.prototype.hasOwnProperty.call(req.body, key)) {
        updates.push(`${map[key]} = ?`);
        if (key === 'durationMinutes' || key === 'position') {
          values.push(req.body[key] !== null ? Number(req.body[key]) : null);
        } else {
          values.push(req.body[key] !== null ? String(req.body[key]).trim() : null);
        }
      }
    });

    if (!updates.length) {
      return res.status(400).json({ message: 'No valid fields provided' });
    }

    updates.push('updated_at = NOW()');
    values.push(lessonId, courseId);

    await db.query(
      `
      UPDATE lessons
      SET ${updates.join(', ')}
      WHERE id = ? AND course_id = ?
      `,
      values
    );

    const [rows] = await db.query(
      `
      SELECT
        id,
        course_id AS courseId,
        title,
        content_type AS contentType,
        content_url AS contentUrl,
        duration_minutes AS durationMinutes,
        position,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM lessons
      WHERE id = ?
      `,
      [lessonId]
    );

    return res.status(200).json({
      message: 'Lesson updated',
      lesson: rows[0]
    });
  } catch (error) {
    return handleError(res, error);
  }
};

exports.deleteLesson = async function deleteLesson(req, res) {
  try {
    const teacherId = req.user.id;
    const courseId = parsePositiveInt(req.params.courseId);
    const lessonId = parsePositiveInt(req.params.lessonId);

    if (!courseId || !lessonId) {
      return res.status(400).json({ message: 'Invalid courseId or lessonId' });
    }

    const [result] = await db.query(
      `
      DELETE l
      FROM lessons l
      INNER JOIN courses c ON c.id = l.course_id
      WHERE l.id = ? AND l.course_id = ? AND c.teacher_id = ?
      `,
      [lessonId, courseId, teacherId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Lesson not found' });
    }

    return res.status(200).json({ message: 'Lesson deleted' });
  } catch (error) {
    return handleError(res, error);
  }
};
