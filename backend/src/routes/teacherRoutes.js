var express = require('express');
var teacherController = require('../controllers/teacherController');
var authMiddleware = require('../middleware/authMiddleware');

var router = express.Router();

// All teacher endpoints require authentication + teacher role
router.use(authMiddleware.authenticate);
router.use(authMiddleware.authorizeRoles('teacher'));

// Note: Profile avatar update moved to authRoutes

// Course management
router.post('/courses', teacherController.createCourse);
router.get('/courses/me', teacherController.getMyCourses);
router.get('/courses/:courseId', teacherController.getMyCourseById);
router.patch('/courses/:courseId', teacherController.updateCourse);

// Lesson management within teacher's courses
router.post('/courses/:courseId/lessons', teacherController.addLesson);
router.patch('/courses/:courseId/lessons/:lessonId', teacherController.updateLesson);
router.delete('/courses/:courseId/lessons/:lessonId', teacherController.deleteLesson);

module.exports = router;
