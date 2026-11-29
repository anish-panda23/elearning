import { courseCategories } from "@/config";
import { Button } from "@/components/ui/button";
import { useContext, useEffect, useState } from "react";
import { StudentContext } from "@/context/student-context";
import {
  checkCoursePurchaseInfoService,
  fetchStudentBoughtCoursesService,
  fetchStudentViewCourseListService,
} from "@/services";
import { AuthContext } from "@/context/auth-context";
import { useNavigate } from "react-router-dom";
import CourseCard from "@/components/common/course-card";
import { Skeleton } from "@/components/ui/skeleton";
import { categoryStyle } from "@/lib/category-style";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  MessageCircle,
  PlayCircle,
  Sparkles,
  Star,
} from "lucide-react";

const labelOf = (options, id) => options.find((o) => o.id === id)?.label;

const STEPS = [
  { icon: Compass, title: "Pick a course", text: "Filter by topic, level and price, and preview lectures for free.", tile: "bg-violet-100 text-violet-700" },
  { icon: PlayCircle, title: "Learn by doing", text: "Short video lessons and quizzes that track your progress.", tile: "bg-amber-100 text-amber-700" },
  { icon: Award, title: "Get certified", text: "Finish the course and earn a certificate to share.", tile: "bg-emerald-100 text-emerald-700" },
];

function StudentHomePage() {
  const { studentViewCoursesList, setStudentViewCoursesList } = useContext(StudentContext);
  const { auth } = useContext(AuthContext);
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [continueCourses, setContinueCourses] = useState([]);

  async function fetchAllStudentViewCourses() {
    const response = await fetchStudentViewCourseListService();
    if (response?.success) setStudentViewCoursesList(response?.data);
    setLoading(false);
  }

  async function fetchContinueLearning() {
    if (!auth?.user?._id) return;
    const response = await fetchStudentBoughtCoursesService(auth.user._id);
    if (response?.success) setContinueCourses((response?.data || []).slice(0, 4));
  }

  async function handleCourseNavigate(courseId) {
    const response = await checkCoursePurchaseInfoService(courseId, auth?.user?._id);
    if (response?.success) {
      navigate(response?.data ? `/course-progress/${courseId}` : `/course/details/${courseId}`);
    }
  }

  useEffect(() => {
    fetchAllStudentViewCourses();
    fetchContinueLearning();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const courses = studentViewCoursesList || [];
  const featured = courses.slice(0, 8);
  const heroCourse = courses.find((c) => c.image);
  const firstName = (auth?.user?.userName || "").split(" ")[0];

  // How many courses each category has, shown on the category tiles
  const countByCategory = courses.reduce((acc, c) => ({ ...acc, [c.category]: (acc[c.category] || 0) + 1 }), {});

  return (
    <div className="min-h-screen">
      {/* ── Hero ─────────────────────────────────────────────── */}
      <section className="relative overflow-hidden">
        {/* Soft colour blobs in the background */}
        <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-violet-200/60 blur-3xl" />
        <div className="pointer-events-none absolute right-0 top-20 h-72 w-72 rounded-full bg-amber-200/50 blur-3xl" />

        <div className="page-wrap relative grid items-center gap-12 py-14 lg:grid-cols-[1.1fr_1fr] lg:py-20">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-violet-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-violet-700 shadow-sm">
              <Sparkles className="h-3.5 w-3.5" />
              {firstName ? `Welcome back, ${firstName}!` : "Now with an AI tutor in every course"}
            </p>
            <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
              Learn skills that <span className="text-highlight">move</span> your career forward
            </h1>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-muted-foreground">
              Bite-sized video lessons, hands-on quizzes and an AI tutor that knows your course. Start free, learn
              at your own pace.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" className="h-12 rounded-full px-7 text-base shadow-lift" onClick={() => navigate("/courses")}>
                Explore courses
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="h-12 rounded-full border-2 bg-white px-7 text-base"
                onClick={() => navigate("/student-courses")}
              >
                My learning
              </Button>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-8 gap-y-3 text-sm">
              {[
                { value: courses.length, label: "courses" },
                { value: courseCategories.length, label: "topics" },
                { value: continueCourses.length, label: "enrolled by you" },
              ].map((stat) => (
                <div key={stat.label}>
                  <span className="text-2xl font-extrabold">{stat.value}</span>
                  <span className="ml-1.5 text-muted-foreground">{stat.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Visual: a featured course image with floating cards */}
          <div className="relative mx-auto w-full max-w-md lg:max-w-none">
            <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-violet-500 via-violet-600 to-fuchsia-500 p-3 shadow-lift">
              <div className="aspect-[4/3.4] overflow-hidden rounded-[2rem] bg-violet-400/40">
                {heroCourse ? (
                  <img src={heroCourse.image} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center">
                    <BookOpen className="h-20 w-20 text-white/70" />
                  </div>
                )}
              </div>
            </div>
            <div className="absolute -left-4 top-8 flex items-center gap-2.5 rounded-2xl bg-white px-4 py-3 shadow-lift sm:-left-8">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
              </span>
              <div>
                <p className="text-sm font-bold leading-none">Learn anywhere</p>
                <p className="mt-1 text-xs text-muted-foreground">Lifetime access</p>
              </div>
            </div>
            <div className="absolute -right-2 bottom-10 flex items-center gap-2.5 rounded-2xl bg-white px-4 py-3 shadow-lift sm:-right-6">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100">
                <MessageCircle className="h-4 w-4 text-violet-600" />
              </span>
              <div>
                <p className="text-sm font-bold leading-none">AI tutor</p>
                <p className="mt-1 text-xs text-muted-foreground">Answers from your notes</p>
              </div>
            </div>
            {heroCourse ? (
              <div className="absolute -bottom-5 left-8 rounded-2xl bg-foreground px-4 py-2.5 text-xs font-semibold text-background shadow-lift">
                🔥 Popular: <span className="font-bold">{heroCourse.title}</span>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* ── Continue learning ────────────────────────────────── */}
      {continueCourses.length > 0 ? (
        <section className="page-wrap py-10">
          <SectionHeading title="Continue learning" subtitle="Pick up right where you left off" action="View all" onAction={() => navigate("/student-courses")} />
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {continueCourses.map((course) => (
              <CourseCard
                key={course.courseId}
                image={course.courseImage}
                title={course.title}
                instructorName={course.instructorName}
                onClick={() => navigate(`/course-progress/${course.courseId}`)}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* ── Categories ───────────────────────────────────────── */}
      <section className="page-wrap py-10">
        <SectionHeading title="Explore by topic" subtitle="Find the right path for what you want to build" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {courseCategories.map((category) => {
            const style = categoryStyle(category.id);
            const count = countByCategory[category.id] || 0;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => navigate(`/courses?category=${category.id}`)}
                className="group flex flex-col items-start gap-4 rounded-3xl border border-border/70 bg-white p-5 text-left shadow-soft transition hover:-translate-y-1 hover:shadow-lift"
              >
                <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${style.tile} transition group-hover:scale-110`}>
                  <style.icon className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm font-bold leading-snug">{category.label}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {count} {count === 1 ? "course" : "courses"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ── Featured courses ─────────────────────────────────── */}
      <section className="page-wrap py-10">
        <SectionHeading title="Featured courses" subtitle="Hand-picked to get you started" action="See all courses" onAction={() => navigate("/courses")} />
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {loading
            ? Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-80 rounded-3xl" />)
            : featured.map((course) => (
                <CourseCard
                  key={course?._id}
                  image={course?.image}
                  title={course?.title}
                  instructorName={course?.instructorName}
                  pricing={course?.pricing}
                  level={course?.level}
                  category={labelOf(courseCategories, course?.category)}
                  lectures={course?.curriculum?.length}
                  students={course?.studentCount ?? course?.students?.length}
                  rating={course?.averageRating}
                  reviewCount={course?.reviewCount}
                  onClick={() => handleCourseNavigate(course?._id)}
                />
              ))}
        </div>
      </section>

      {/* ── How it works ─────────────────────────────────────── */}
      <section className="page-wrap py-10">
        <SectionHeading title="How it works" subtitle="Three simple steps from curious to certified" />
        <div className="grid gap-5 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <div key={step.title} className="relative rounded-3xl border border-border/70 bg-white p-6 shadow-soft">
              <span className="absolute right-6 top-5 text-5xl font-extrabold text-muted">0{i + 1}</span>
              <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${step.tile}`}>
                <step.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-5 text-lg font-bold">{step.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{step.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── AI tutor banner ──────────────────────────────────── */}
      <section className="page-wrap py-10">
        <div className="relative overflow-hidden rounded-[2.5rem] bg-foreground px-8 py-12 text-background sm:px-12">
          <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-violet-500/40 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-fuchsia-500/30 blur-3xl" />
          <div className="relative grid items-center gap-8 md:grid-cols-[1.3fr_1fr]">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" /> AI Course Assistant
              </p>
              <h2 className="mt-4 text-3xl font-extrabold leading-tight sm:text-4xl">Stuck on a lesson? Just ask.</h2>
              <p className="mt-3 max-w-md text-background/70">
                Every course has an AI tutor that answers from the course&apos;s own notes, writes practice quizzes and
                explains code step by step.
              </p>
              <Button size="lg" className="mt-7 h-12 rounded-full bg-white px-7 text-base text-foreground hover:bg-white/90" onClick={() => navigate("/courses")}>
                Try it in a course
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
            <ul className="space-y-3">
              {["Answers based on your course notes", "Quizzes generated for each lecture", "Short or detailed, as you like"].map((item) => (
                <li key={item} className="flex items-center gap-3 rounded-2xl bg-white/5 px-4 py-3 text-sm font-medium backdrop-blur">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}

function SectionHeading({ title, subtitle, action, onAction }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h2>
        {subtitle ? <p className="mt-1 text-muted-foreground">{subtitle}</p> : null}
      </div>
      {action ? (
        <button type="button" onClick={onAction} className="group inline-flex items-center gap-1.5 text-sm font-bold text-primary">
          {action}
          <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
        </button>
      ) : null}
    </div>
  );
}

export default StudentHomePage;
