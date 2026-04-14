const express = require('express');
const learnerController = require('../controllers/learnerController');
const { authenticate } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');

const router = express.Router();

// All learner routes require authenticated learner access
router.use(authenticate, requireRole(['learner']));

// Browse courses
router.get('/courses', learnerController.listCourses);
router.get('/courses/:courseId', learnerController.getCourseDetails);

// Enrollment & progress
router.post('/courses/:courseId/enroll', learnerController.enrollInCourse);
router.get('/enrollments', learnerController.listMyEnrollments);
router.get('/courses/:courseId/progress', learnerController.getMyCourseProgress);
router.patch('/courses/:courseId/progress', learnerController.updateMyCourseProgress);

// Reviews (allowed after >=10% completion)
router.post('/courses/:courseId/reviews', learnerController.addOrUpdateCourseReview);
router.get('/courses/:courseId/reviews', learnerController.listCourseReviews);

// Note: removed avatar signed url and update avatar because they are in authRoutes
module.exports = router;
