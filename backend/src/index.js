require("dotenv").config();
var express = require("express");
var cookieParser = require("cookie-parser");

var authRoutes = require("./routes/authRoutes");
var learnerRoutes = require("./routes/learnerRoutes");
var teacherRoutes = require("./routes/teacherRoutes");
var adminRoutes = require("./routes/adminRoutes");
var courseRoutes = require("./routes/courseRoutes");

var app = express();

app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.get("/health", function (req, res) {
  res.status(200).json({
    ok: true,
    service: "course-management-backend",
    timestamp: new Date().toISOString(),
  });
});

app.get("/", function (req, res) {
  res.status(200).json({
    message: "Course Management Backend API",
    docs: {
      health: "GET /health",
      auth: "/api/auth",
      learner: "/api/learner",
      teacher: "/api/teacher",
      admin: "/api/admin",
      courses: "/api/courses",
    },
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/learner", learnerRoutes);
app.use("/api/teacher", teacherRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/courses", courseRoutes);

app.use(function (req, res) {
  res.status(404).json({
    error: "Not Found",
    message: "The requested endpoint does not exist",
  });
});

app.use(function (err, req, res, next) {
  var status = err.status || 500;
  res.status(status).json({
    error: status === 500 ? "Internal Server Error" : "Request Error",
    message: err.message || "Something went wrong",
  });
});

var PORT = parseInt(process.env.PORT || "3000", 10);

if (require.main === module) {
  app.listen(PORT, function () {
    console.log("Server running on port " + PORT);
  });
}

module.exports = app;
