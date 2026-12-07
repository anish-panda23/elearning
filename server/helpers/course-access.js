const Course = require("../models/Course");
const StudentCourses = require("../models/StudentCourses");

// A user can access a course's live features if they teach it or are enrolled in it.
const canAccessCourse = async (user, courseId) => {
  if (!user?._id || !courseId) return false;
  try {
    const course = await Course.findById(courseId).select("instructorId students.studentId").lean();
    if (!course) return false;
    const userId = String(user._id);
    return (
      course.instructorId === userId ||
      (course.students || []).some((student) => student.studentId === userId)
    );
  } catch (e) {
    return false; // invalid ObjectId
  }
};

// AI tutor and quizzes: like canAccessCourse, plus admins and anyone with the course in
// their purchases. Requests without a course need only a login.
const canUseCourseAI = async (user, courseId) => {
  if (!courseId) return true;
  if (user?.role === "admin") return true;
  if (await canAccessCourse(user, courseId)) return true;
  const bought = await StudentCourses.exists({
    userId: String(user._id),
    "courses.courseId": String(courseId),
  });
  return Boolean(bought);
};

module.exports = { canAccessCourse, canUseCourseAI };
