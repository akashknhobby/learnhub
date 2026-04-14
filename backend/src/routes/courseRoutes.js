const express = require('express');
const courseController = require('../controllers/courseController');

const router = express.Router();

/**
 * Public course endpoints
 */
router.get('/', courseController.listCourses);
router.get('/:courseIdOrSlug', courseController.getCourseDetails);

module.exports = router;
