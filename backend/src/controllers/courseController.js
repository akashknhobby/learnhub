const db = require('../db/connection');

function parseJsonField(value, fallback) {
  if (!value) return fallback;
  try {
    return JSON.parse(value);
  } catch (err) {
    return fallback;
  }
}

function mapCourseRow(row) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    shortDescription: row.short_description,
    description: row.description,
    teacher: {
      id: row.teacher_id,
      name: row.teacher_name,
      email: row.teacher_email,
      avatarUrl: row.teacher_avatar_url
    },
    level: row.level,
    language: row.language,
    tags: parseJsonField(row.tags, []),
    category: row.category,
    bannerUrl: row.banner_url,
    price: Number(row.price || 0),
    isPublished: !!row.is_published,
    averageRating: row.average_rating !== null ? Number(row.average_rating) : null,
    reviewsCount: Number(row.reviews_count || 0),
    lessonsCount: Number(row.lessons_count || 0),
    enrolledCount: Number(row.enrolled_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function listCourses(req, res) {
  try {
    const {
      q,
      category,
      level,
      language,
      teacherId,
      minRating,
      sortBy = 'recent',
      page = 1,
      limit = 10
    } = req.query;

    const safePage = Math.max(parseInt(page, 10) || 1, 1);
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
    const offset = (safePage - 1) * safeLimit;

    const where = ['c.is_published = 1'];
    const params = [];

    if (q) {
      where.push('(c.title LIKE ? OR c.short_description LIKE ? OR c.description LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like);
    }

    if (category) {
      where.push('c.category = ?');
      params.push(category);
    }

    if (level) {
      where.push('c.level = ?');
      params.push(level);
    }

    if (language) {
      where.push('c.language = ?');
      params.push(language);
    }

    if (teacherId) {
      where.push('c.teacher_id = ?');
      params.push(Number(teacherId));
    }

    if (minRating) {
      where.push('(SELECT AVG(r.rating) FROM course_reviews r WHERE r.course_id = c.id) >= ?');
      params.push(Number(minRating));
    }

    let orderBy = 'c.created_at DESC';
    if (sortBy === 'rating') orderBy = 'average_rating DESC, c.created_at DESC';
    if (sortBy === 'popular') orderBy = 'enrolled_count DESC, c.created_at DESC';
    if (sortBy === 'title') orderBy = 'c.title ASC';

    const [countRows] = await db.query(
      `
      SELECT COUNT(*) AS total
      FROM courses c
      WHERE ${where.join(' AND ')}
      `,
      params
    );

    const [rows] = await db.query(
      `
      SELECT
        c.*,
        u.name AS teacher_name,
        u.email AS teacher_email,
        u.avatar_url AS teacher_avatar_url,
        (
          SELECT AVG(r.rating)
          FROM course_reviews r
          WHERE r.course_id = c.id
        ) AS average_rating,
        (
          SELECT COUNT(*)
          FROM course_reviews r
          WHERE r.course_id = c.id
        ) AS reviews_count,
        (
          SELECT COUNT(*)
          FROM lessons l
          WHERE l.course_id = c.id
        ) AS lessons_count,
        (
          SELECT COUNT(*)
          FROM enrollments e
          WHERE e.course_id = c.id
        ) AS enrolled_count
      FROM courses c
      INNER JOIN users u ON u.id = c.teacher_id
      WHERE ${where.join(' AND ')}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
      `,
      params.concat([safeLimit, offset])
    );

    return res.json({
      success: true,
      pagination: {
        total: Number(countRows[0].total || 0),
        page: safePage,
        limit: safeLimit,
        totalPages: Math.ceil(Number(countRows[0].total || 0) / safeLimit)
      },
      data: rows.map(mapCourseRow)
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Failed to list courses',
      error: err.message
    });
  }
}

async function getCourseDetails(req, res) {
  try {
    const { courseIdOrSlug } = req.params;

    const [courseRows] = await db.query(
      `
      SELECT
        c.*,
        u.name AS teacher_name,
        u.email AS teacher_email,
        u.avatar_url AS teacher_avatar_url,
        (
          SELECT AVG(r.rating)
          FROM course_reviews r
          WHERE r.course_id = c.id
        ) AS average_rating,
        (
          SELECT COUNT(*)
          FROM course_reviews r
          WHERE r.course_id = c.id
        ) AS reviews_count,
        (
          SELECT COUNT(*)
          FROM lessons l
          WHERE l.course_id = c.id
        ) AS lessons_count,
        (
          SELECT COUNT(*)
          FROM enrollments e
          WHERE e.course_id = c.id
        ) AS enrolled_count
      FROM courses c
      INNER JOIN users u ON u.id = c.teacher_id
      WHERE c.id = ? OR c.slug = ?
      LIMIT 1
      `,
      [courseIdOrSlug, courseIdOrSlug]
    );

    if (!courseRows.length) {
      return res.status(404).json({
        success: false,
        message: 'Course not found'
      });
    }

    const course = courseRows[0];

    if (!course.is_published) {
      return res.status(404).json({
        success: false,
        message: 'Course not found'
      });
    }

    const [lessonRows] = await db.query(
      `
      SELECT
        id,
        course_id,
        title,
        lesson_order,
        duration_minutes,
        is_preview,
        created_at,
        updated_at
      FROM lessons
      WHERE course_id = ?
      ORDER BY lesson_order ASC, id ASC
      `,
      [course.id]
    );

    const [reviewRows] = await db.query(
      `
      SELECT
        r.id,
        r.course_id,
        r.user_id,
        r.rating,
        r.comment,
        r.created_at,
        r.updated_at,
        u.name AS learner_name,
        u.avatar_url AS learner_avatar_url
      FROM course_reviews r
      INNER JOIN users u ON u.id = r.user_id
      WHERE r.course_id = ?
      ORDER BY r.created_at DESC
      LIMIT 100
      `,
      [course.id]
    );

    return res.json({
      success: true,
      data: {
        ...mapCourseRow(course),
        lessons: lessonRows.map((l) => ({
          id: l.id,
          courseId: l.course_id,
          title: l.title,
          order: l.lesson_order,
          durationMinutes: Number(l.duration_minutes || 0),
          isPreview: !!l.is_preview,
          createdAt: l.created_at,
          updatedAt: l.updated_at
        })),
        reviews: reviewRows.map((r) => ({
          id: r.id,
          courseId: r.course_id,
          userId: r.user_id,
          learner: {
            id: r.user_id,
            name: r.learner_name,
            avatarUrl: r.learner_avatar_url
          },
          rating: Number(r.rating),
          comment: r.comment,
          createdAt: r.created_at,
          updatedAt: r.updated_at
        }))
      }
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Failed to get course details',
      error: err.message
    });
  }
}

module.exports = {
  listCourses,
  getCourseDetails
};
