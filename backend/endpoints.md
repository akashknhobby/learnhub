# Backend Endpoints

## Base Path
The API is available at `http://localhost:3000`

---

## 1. Health
- `GET /health` : Returns API health status.

---

## 2. Auth Endpoints (`/api/auth`)
- `POST /api/auth/signup/learner` : Register a new learner
- `POST /api/auth/login` : Login user to generate token
- `POST /api/auth/logout` : Logout and clear token
- `POST /api/auth/avatar/signed-url` : Generate pre-signed URL for avatar upload
- `GET /api/auth/me` : Fetch current user's profile
- `PATCH /api/auth/me/avatar` : Update current user's avatar URL

---

## 3. Learner Endpoints (`/api/learner`)
*(Requires authentication and `learner` role)*
- `GET /api/learner/courses` : Browse active/published courses
- `GET /api/learner/courses/:courseId` : View specifics of a course and its lessons
- `POST /api/learner/courses/:courseId/enroll` : Enroll in a specific course
- `GET /api/learner/enrollments` : View enrolled courses
- `GET /api/learner/courses/:courseId/progress` : Get current progress percentage in a course
- `PATCH /api/learner/courses/:courseId/progress` : Update progress percentage in a course
- `POST /api/learner/courses/:courseId/reviews` : Add or update a review (if >= 10% progress)
- `GET /api/learner/courses/:courseId/reviews` : View reviews for a course

---

## 4. Teacher Endpoints (`/api/teacher`)
*(Requires authentication and `teacher` role)*
- `POST /api/teacher/courses` : Create a new course (Draft mode initially)
- `GET /api/teacher/courses/me` : List courses created by the teacher
- `GET /api/teacher/courses/:courseId` : Get full details and lessons of a specific course owned by the teacher
- `PATCH /api/teacher/courses/:courseId` : Update details of a course (title, status, etc)
- `POST /api/teacher/courses/:courseId/lessons` : Add a new lesson to a course
- `PATCH /api/teacher/courses/:courseId/lessons/:lessonId` : Edit an existing lesson
- `DELETE /api/teacher/courses/:courseId/lessons/:lessonId` : Delete a lesson from the course

---

## 5. Admin Endpoints (`/api/admin`)
*(Requires authentication and `admin` role)*
- `GET /api/admin/users` : List users across the platform
- `GET /api/admin/users/:userId` : Get specifics of a user
- `PATCH /api/admin/users/:userId/status` : Activate or deactivate a user
- `DELETE /api/admin/users/:userId` : Permanently delete a user
- `POST /api/admin/accounts/staff` : Provision admin or teacher accounts
- `GET /api/admin/courses` : List all courses on the platform regardless of status
- `GET /api/admin/courses/:courseId` : View all course details
- `DELETE /api/admin/courses/:courseId` : Delete any course

---

## 6. Public Course Endpoints (`/api/courses`)
- `GET /api/courses` : Search and filter public published courses with pagination
- `GET /api/courses/:courseIdOrSlug` : View course details and preview lessons
