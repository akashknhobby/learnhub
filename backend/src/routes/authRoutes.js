var express = require("express");
var authController = require("../controllers/authController");
var authMiddleware = require("../middleware/authMiddleware");

var router = express.Router();

// Public auth routes
router.post("/signup/learner", authController.signupLearner);
router.post("/login", authController.login);
router.post("/logout", (req, res) => {
  res.clearCookie('token');
  res.status(200).json({ message: 'logged out' });
});

// Avatar signed URL (learner/teacher/admin can update their own avatar)
router.post(
  "/avatar/signed-url",
  authMiddleware.requireAuth,
  authController.createAvatarUploadUrl
);

// Profile
router.get("/me", authMiddleware.requireAuth, authController.me);
router.patch("/me/avatar", authMiddleware.requireAuth, authController.updateAvatar);

module.exports = router;
