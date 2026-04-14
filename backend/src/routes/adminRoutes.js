var express = require("express");

var adminController = require("../controllers/adminController");
var authMiddleware = require("../middleware/authMiddleware");
var roleMiddleware = require("../middleware/roleMiddleware");

var router = express.Router();

/**
 * Admin-only access for all routes below
 */
router.use(authMiddleware.requireAuth);
router.use(roleMiddleware.requireRole(["admin"]));

/**
 * User management
 */
router.get("/users", adminController.listUsers);
router.get("/users/:userId", adminController.getUserById);
router.patch("/users/:userId/status", adminController.updateUserStatus);
router.delete("/users/:userId", adminController.deleteUser);

/**
 * Admin account and teacher account provisioning
 */
router.post("/accounts/staff", adminController.createStaffAccount);

/**
 * Course management (no editing course content)
 */
router.get("/courses", adminController.listCourses);
router.get("/courses/:courseId", adminController.getCourseById);
router.delete("/courses/:courseId", adminController.deleteCourse);

module.exports = router;
