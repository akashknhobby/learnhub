const db = require("../db/pool");

function sendError(res, statusCode, message) {
  return res.status(statusCode).json({ error: message });
}

async function listCourses(req, res) {
  try {
    const [rows] = await db.query(
      `
      SELECT
        c.id,
        c.title,
        c.description,
        c.banner_url AS bannerUrl,
        c.category,
        c.level,
        c.is_published AS isPublished,
        c.created_at AS createdAt,
        c.updated_at AS updatedAt,
        t.id AS teacherId,
        t.full_name AS teacherName,
        COALESCE(r.avg_rating, 0) AS averageRating,
        COALESCE(r.review_count, 0) AS reviewCount,
        COUNT(cl.id) AS totalLessons
      FROM courses c
      JOIN users t ON t.id = c.teacher_id
      LEFT JOIN course_lessons cl ON cl.course_id = c.id
      LEFT JOIN (
        SELECT
          course_id,
          ROUND(AVG(rating), 2) AS avg_rating,
          COUNT(*) AS review_count
        FROM course_reviews
        GROUP BY course_id
      ) r ON r.course_id = c.id
      WHERE c.is_deleted = 0
        AND c.is_published = 1
      GROUP BY c.id
      ORDER BY c.created_at DESC
      `
    );

    return res.json({ courses: rows });
  } catch (err) {
    return sendError(res, 500, "Failed to fetch courses");
  }
}

async function getCourseDetails(req, res) {
  try {
    const courseId = Number(req.params.courseId);
    if (!courseId) return sendError(res, 400, "Invalid course id");

    const [[course]] = await db.query(
      `
      SELECT
        c.id,
        c.title,
        c.description,
        c.banner_url AS bannerUrl,
        c.category,
        c.level,
        c.is_published AS isPublished,
        c.created_at AS createdAt,
        c.updated_at AS updatedAt,
        t.id AS teacherId,
        t.full_name AS teacherName,
        COALESCE(r.avg_rating, 0) AS averageRating,
        COALESCE(r.review_count, 0) AS reviewCount
      FROM courses c
      JOIN users t ON t.id = c.teacher_id
      LEFT JOIN (
        SELECT
          course_id,
          ROUND(AVG(rating), 2) AS avg_rating,
          COUNT(*) AS review_count
        FROM course_reviews
        GROUP BY course_id
      ) r ON r.course_id = c.id
      WHERE c.id = ?
        AND c.is_deleted = 0
        AND c.is_published = 1
      `,
      [courseId]
    );

    if (!course) return sendError(res, 404, "Course not found");

    const [lessons] = await db.query(
      `
      SELECT
        id,
        title,
        lesson_order AS lessonOrder,
        duration_minutes AS durationMinutes
      FROM course_lessons
      WHERE course_id = ?
      ORDER BY lesson_order ASC
      `,
      [courseId]
    );

    return res.json({
      course: {
        ...course,
        lessons
      }
    });
  } catch (err) {
    return sendError(res, 500, "Failed to fetch course details");
  }
}

async function enrollInCourse(req, res) {
  try {
    const learnerId = req.user.id;
    const courseId = Number(req.params.courseId);

    if (!courseId) return sendError(res, 400, "Invalid course id");

    const [[course]] = await db.query(
      `
      SELECT id
      FROM courses
      WHERE id = ?
        AND is_deleted = 0
        AND is_published = 1
      `,
      [courseId]
    );

    if (!course) return sendError(res, 404, "Course not found");

    const [[existing]] = await db.query(
      `
      SELECT id
      FROM course_enrollments
      WHERE learner_id = ?
        AND course_id = ?
      `,
      [learnerId, courseId]
    );

    if (existing) return sendError(res, 409, "Already enrolled in this course");

    await db.query(
      `
      INSERT INTO course_enrollments (learner_id, course_id, progress_percent)
      VALUES (?, ?, 0)
      `,
      [learnerId, courseId]
    );

    return res.status(201).json({ message: "Enrollment successful" });
  } catch (err) {
    return sendError(res, 500, "Failed to enroll in course");
  }
}

async function listMyEnrollments(req, res) {
  try {
    const learnerId = req.user.id;

    const [rows] = await db.query(
      `
      SELECT
        ce.id AS enrollmentId,
        ce.course_id AS courseId,
        ce.progress_percent AS progressPercent,
        ce.created_at AS enrolledAt,
        c.title,
        c.description,
        c.banner_url AS bannerUrl,
        c.category,
        c.level,
        t.id AS teacherId,
        t.full_name AS teacherName,
        COUNT(cl.id) AS totalLessons
      FROM course_enrollments ce
      JOIN courses c ON c.id = ce.course_id
      JOIN users t ON t.id = c.teacher_id
      LEFT JOIN course_lessons cl ON cl.course_id = c.id
      WHERE ce.learner_id = ?
        AND c.is_deleted = 0
      GROUP BY ce.id
      ORDER BY ce.created_at DESC
      `,
      [learnerId]
    );

    return res.json({ enrollments: rows });
  } catch (err) {
    return sendError(res, 500, "Failed to fetch enrollments");
  }
}

async function getMyCourseProgress(req, res) {
  try {
    const learnerId = req.user.id;
    const courseId = Number(req.params.courseId);

    if (!courseId) return sendError(res, 400, "Invalid course id");

    const [[enrollment]] = await db.query(
      `
      SELECT
        ce.id,
        ce.progress_percent AS progressPercent,
        ce.updated_at AS lastUpdated
      FROM course_enrollments ce
      JOIN courses c ON c.id = ce.course_id
      WHERE ce.learner_id = ?
        AND ce.course_id = ?
        AND c.is_deleted = 0
      `,
      [learnerId, courseId]
    );

    if (!enrollment) return sendError(res, 404, "Enrollment not found");

    return res.json({ progress: enrollment });
  } catch (err) {
    return sendError(res, 500, "Failed to fetch progress");
  }
}

async function updateMyCourseProgress(req, res) {
  try {
    const learnerId = req.user.id;
    const courseId = Number(req.params.courseId);
    const progressPercent = Number(req.body.progressPercent);

    if (!courseId) return sendError(res, 400, "Invalid course id");
    if (Number.isNaN(progressPercent) || progressPercent < 0 || progressPercent > 100) {
      return sendError(res, 400, "progressPercent must be between 0 and 100");
    }

    const [[enrollment]] = await db.query(
      `
      SELECT id
      FROM course_enrollments
      WHERE learner_id = ?
        AND course_id = ?
      `,
      [learnerId, courseId]
    );

    if (!enrollment) return sendError(res, 404, "Enrollment not found");

    await db.query(
      `
      UPDATE course_enrollments
      SET progress_percent = ?
      WHERE learner_id = ?
        AND course_id = ?
      `,
      [progressPercent, learnerId, courseId]
    );

    return res.json({ message: "Progress updated successfully" });
  } catch (err) {
    return sendError(res, 500, "Failed to update progress");
  }
}

async function addOrUpdateCourseReview(req, res) {
  try {
    const learnerId = req.user.id;
    const courseId = Number(req.params.courseId);
    const rating = Number(req.body.rating);
    const comment = (req.body.comment || "").trim();

    if (!courseId) return sendError(res, 400, "Invalid course id");
    if (![1, 2, 3, 4, 5].includes(rating)) {
      return sendError(res, 400, "rating must be an integer from 1 to 5");
    }

    const [[enrollment]] = await db.query(
      `
      SELECT id, progress_percent AS progressPercent
      FROM course_enrollments
      WHERE learner_id = ?
        AND course_id = ?
      `,
      [learnerId, courseId]
    );

    if (!enrollment) return sendError(res, 403, "You are not enrolled in this course");
    if (enrollment.progressPercent < 10) {
      return sendError(res, 403, "You can review only after completing at least 10%");
    }

    await db.query(
      `
      INSERT INTO course_reviews (course_id, learner_id, rating, comment)
      VALUES (?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        rating = VALUES(rating),
        comment = VALUES(comment),
        updated_at = CURRENT_TIMESTAMP
      `,
      [courseId, learnerId, rating, comment || null]
    );

    return res.status(201).json({ message: "Review saved successfully" });
  } catch (err) {
    return sendError(res, 500, "Failed to save review");
  }
}

async function listCourseReviews(req, res) {
  try {
    const courseId = Number(req.params.courseId);
    if (!courseId) return sendError(res, 400, "Invalid course id");

    const [rows] = await db.query(
      `
      SELECT
        cr.id,
        cr.rating,
        cr.comment,
        cr.created_at AS createdAt,
        cr.updated_at AS updatedAt,
        u.id AS learnerId,
        u.full_name AS learnerName,
        u.avatar_url AS learnerAvatarUrl
      FROM course_reviews cr
      JOIN users u ON u.id = cr.learner_id
      JOIN courses c ON c.id = cr.course_id
      WHERE cr.course_id = ?
        AND c.is_deleted = 0
      ORDER BY cr.created_at DESC
      `,
      [courseId]
    );

    return res.json({ reviews: rows });
  } catch (err) {
    return sendError(res, 500, "Failed to fetch course reviews");
  }
}

module.exports = {
  listCourses,
  getCourseDetails,
  enrollInCourse,
  listMyEnrollments,
  getMyCourseProgress,
  updateMyCourseProgress,
  addOrUpdateCourseReview,
  listCourseReviews
};
