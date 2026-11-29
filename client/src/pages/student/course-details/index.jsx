import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import VideoPlayer from "@/components/video-player";
import { StudentContext } from "@/context/student-context";
import {
  createPaymentService,
  fetchPaymentMethodsService,
  fetchStudentViewCourseDetailsService,
} from "@/services";
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  CreditCard,
  Globe,
  Infinity as InfinityIcon,
  Lock,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { useContext, useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { courseCategories } from "@/config";
import { categoryStyle } from "@/lib/category-style";
import CourseReviews from "@/components/common/CourseReviews";

function StudentViewCourseDetailsPage() {
  const {
    studentViewCourseDetails,
    setStudentViewCourseDetails,
    currentCourseDetailsId,
    setCurrentCourseDetailsId,
    loadingState,
    setLoadingState,
  } = useContext(StudentContext);

  const navigate = useNavigate();

  const [displayCurrentVideoFreePreview, setDisplayCurrentVideoFreePreview] =
    useState(null);
  const [showFreePreviewDialog, setShowFreePreviewDialog] = useState(false);
  // Until the server answers, offer both; it decides which providers have keys
  const [paymentMethods, setPaymentMethods] = useState({ paypal: true, stripe: true });
  const [paymentLoading, setPaymentLoading] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const { id } = useParams();

  useEffect(() => {
    fetchPaymentMethodsService()
      .then((response) => response?.success && setPaymentMethods(response.data))
      .catch(() => {});
  }, []);
  const location = useLocation();

  async function fetchStudentViewCourseDetails() {
    const response = await fetchStudentViewCourseDetailsService(
      currentCourseDetailsId
    );

    if (response?.success) {
      setStudentViewCourseDetails(response?.data);
      setLoadingState(false);
    } else {
      setStudentViewCourseDetails(null);
      setLoadingState(false);
    }
  }

  function handleSetFreePreview(getCurrentVideoInfo) {
    setDisplayCurrentVideoFreePreview(getCurrentVideoInfo?.videoUrl);
  }

  async function handleCreatePayment(paymentMethod = "paypal") {
    // The server reads price, title and instructor from the database; only these two matter
    const paymentPayload = {
      courseId: studentViewCourseDetails?._id,
      paymentMethod,
    };

    setPaymentError("");
    setPaymentLoading(paymentMethod);
    let response;
    try {
      response = await createPaymentService(paymentPayload);
    } catch (e) {
      response = e?.response?.data;
    } finally {
      setPaymentLoading("");
    }

    if (!response?.success) {
      setPaymentError(response?.message || "Could not start the payment. Please try again.");
      return;
    }

    if (response.success) {
      sessionStorage.setItem(
        "currentOrderId",
        JSON.stringify(response?.data?.orderId)
      );
      const approveUrl = response?.data?.approveUrl || "";
      if (approveUrl) {
        // Use client-side navigation for same-origin URLs (mock / demo mode)
        // so we don't lose the sessionStorage token on full page reload.
        try {
          const urlObj = new URL(approveUrl);
          if (urlObj.origin === window.location.origin) {
            navigate(urlObj.pathname + urlObj.search);
          } else {
            // Real PayPal URL – must do a hard redirect to external site
            window.location.href = approveUrl;
          }
        } catch {
          window.location.href = approveUrl;
        }
      }
    }
  }

  useEffect(() => {
    if (displayCurrentVideoFreePreview !== null) setShowFreePreviewDialog(true);
  }, [displayCurrentVideoFreePreview]);

  useEffect(() => {
    if (currentCourseDetailsId !== null) fetchStudentViewCourseDetails();
  }, [currentCourseDetailsId]);

  useEffect(() => {
    if (id) setCurrentCourseDetailsId(id);
  }, [id]);

  useEffect(() => {
    if (!location.pathname.includes("course/details")) {
      setStudentViewCourseDetails(null);
      setCurrentCourseDetailsId(null);
    }
  }, [location.pathname]);

  if (loadingState) {
    return (
      <div className="page-wrap space-y-4 py-8">
        <Skeleton className="h-48 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }


  const getIndexOfFreePreviewUrl =
    studentViewCourseDetails !== null
      ? studentViewCourseDetails?.curriculum?.findIndex(
          (item) => item.freePreview
        )
      : -1;

  const createdOn = studentViewCourseDetails?.date
    ? String(studentViewCourseDetails.date).split("T")[0]
    : "Recently";
  const studentCount = studentViewCourseDetails?.students?.length || 0;
  const objectives = studentViewCourseDetails?.objectives
    ? studentViewCourseDetails.objectives.split(",")
    : [];

  const course = studentViewCourseDetails;
  const style = categoryStyle(course?.category);
  const categoryLabel = courseCategories.find((c) => c.id === course?.category)?.label || course?.category;
  const lectureCount = course?.curriculum?.length || 0;
  const instructorInitial = (course?.instructorName || "?").charAt(0).toUpperCase();

  return (
    <div className="pb-10">
      {/* ── Header: soft pastel band ─────────────────────────── */}
      <section className="relative overflow-hidden border-b border-border/60 bg-gradient-to-br from-violet-50 via-background to-amber-50">
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-violet-200/50 blur-3xl" />
        <div className="page-wrap relative py-10 lg:py-14">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${style.tile}`}>
              <style.icon className="h-3.5 w-3.5" />
              {categoryLabel}
            </span>
            <span className="rounded-full bg-white px-3 py-1 text-xs font-bold capitalize shadow-sm">{course?.level}</span>
          </div>
          <h1 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight md:text-5xl">{course?.title}</h1>
          {course?.subtitle ? (
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">{course.subtitle}</p>
          ) : null}

          <div className="mt-6 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 font-bold text-white ring-4 ring-white">
              {instructorInitial}
            </span>
            <div>
              <p className="text-xs text-muted-foreground">Created by</p>
              <p className="font-bold">{course?.instructorName}</p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-2 text-sm">
            {[
              { icon: BookOpen, text: `${lectureCount} ${lectureCount === 1 ? "lecture" : "lectures"}` },
              { icon: Users, text: `${studentCount} ${studentCount === 1 ? "student" : "students"}` },
              { icon: Globe, text: course?.primaryLanguage },
              { icon: Calendar, text: `Created ${createdOn}` },
            ].map((item) => (
              <span key={item.text} className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-white/80 px-3 py-1.5 font-medium capitalize text-muted-foreground backdrop-blur">
                <item.icon className="h-4 w-4 text-primary" />
                {item.text}
              </span>
            ))}
          </div>
        </div>
      </section>

      <div className="page-wrap mt-8 flex flex-col gap-8 lg:flex-row">
        <main className="min-w-0 flex-1 space-y-6">
          {objectives.length > 0 ? (
            <Section title="What you'll learn">
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {objectives.map((objective, index) => (
                  <li key={index} className="flex items-start gap-3 rounded-2xl bg-emerald-50/70 p-3.5">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                    <span className="text-sm leading-relaxed">{objective.trim()}</span>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          <Section title="About this course">
            <p className="whitespace-pre-line leading-relaxed text-muted-foreground">{course?.description}</p>
          </Section>

          <Section title="Curriculum" aside={`${lectureCount} ${lectureCount === 1 ? "lecture" : "lectures"}`}>
            <ol className="space-y-2.5">
              {course?.curriculum?.map((lecture, index) => (
                <li key={lecture?._id || index}>
                  <button
                    type="button"
                    disabled={!lecture?.freePreview}
                    onClick={() => lecture?.freePreview && handleSetFreePreview(lecture)}
                    className="flex w-full items-center gap-4 rounded-2xl border border-border/70 bg-white p-3.5 text-left transition enabled:hover:border-primary/40 enabled:hover:bg-secondary/50 disabled:cursor-default"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-sm font-bold text-muted-foreground">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="flex-1 text-sm font-semibold">{lecture?.title}</span>
                    {lecture?.freePreview ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">
                        <PlayCircle className="h-3.5 w-3.5" />
                        Preview
                      </span>
                    ) : (
                      <Lock className="h-4 w-4 text-muted-foreground/60" />
                    )}
                  </button>
                </li>
              ))}
            </ol>
          </Section>

          <Section title="Student reviews">
            <CourseReviews courseId={id} />
          </Section>
        </main>

        {/* ── Purchase card: sticks while you scroll ── */}
        <aside className="w-full lg:w-[380px]">
          <div className="sticky top-24 overflow-hidden rounded-[2rem] border border-border/70 bg-white p-3 shadow-lift">
            <div className="aspect-video overflow-hidden rounded-3xl bg-slate-900">
              <VideoPlayer
                url={getIndexOfFreePreviewUrl !== -1 ? course?.curriculum[getIndexOfFreePreviewUrl].videoUrl : ""}
                width="100%"
                height="100%"
              />
            </div>
            <div className="p-4 pt-5">
              <div className="flex items-baseline gap-2">
                <p className="text-4xl font-extrabold tracking-tight">
                  {Number(course?.pricing) === 0 ? "Free" : `$${course?.pricing}`}
                </p>
                <p className="text-sm text-muted-foreground">one-time</p>
              </div>
              <div className="mt-5 space-y-2.5">
                {paymentMethods.stripe && (
                  <Button
                    onClick={() => handleCreatePayment("stripe")}
                    disabled={Boolean(paymentLoading)}
                    className="h-12 w-full gap-2 rounded-full text-base shadow-lift"
                  >
                    <CreditCard className="h-4 w-4" />
                    {paymentLoading === "stripe" ? "Redirecting…" : "Pay with card"}
                  </Button>
                )}
                {paymentMethods.paypal && (
                  <Button
                    onClick={() => handleCreatePayment("paypal")}
                    disabled={Boolean(paymentLoading)}
                    variant={paymentMethods.stripe ? "outline" : "default"}
                    className="h-12 w-full rounded-full border-2 text-base"
                  >
                    {paymentLoading === "paypal" ? "Redirecting…" : "Pay with PayPal"}
                  </Button>
                )}
                {paymentError && <p className="text-sm text-red-600">{paymentError}</p>}
                {paymentMethods.demo && (
                  <p className="text-center text-xs text-muted-foreground">Demo mode: no real payment is taken.</p>
                )}
              </div>
              <ul className="mt-6 space-y-2.5 border-t border-dashed pt-5 text-sm">
                {[
                  { icon: InfinityIcon, text: "Lifetime access" },
                  { icon: Sparkles, text: "AI tutor for this course" },
                  { icon: ShieldCheck, text: "Certificate of completion" },
                ].map((perk) => (
                  <li key={perk.text} className="flex items-center gap-3 text-muted-foreground">
                    <perk.icon className="h-4 w-4 text-primary" />
                    {perk.text}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </aside>
      </div>
      <Dialog
        open={showFreePreviewDialog}
        onOpenChange={() => {
          setShowFreePreviewDialog(false);
          setDisplayCurrentVideoFreePreview(null);
        }}
      >
        <DialogContent className="w-[800px]">
          <DialogHeader>
            <DialogTitle>Course preview</DialogTitle>
          </DialogHeader>
          <div className="aspect-video overflow-hidden rounded-lg bg-black">
            <VideoPlayer
              url={displayCurrentVideoFreePreview}
              width="100%"
              height="100%"
            />
          </div>
          <div className="flex flex-col gap-2">
            {studentViewCourseDetails?.curriculum
              ?.filter((item) => item.freePreview)
              .map((filteredItem) => (
                <button
                  key={filteredItem?._id}
                  type="button"
                  onClick={() => handleSetFreePreview(filteredItem)}
                  className="rounded-md px-2 py-1 text-left text-sm font-medium hover:bg-muted"
                >
                  {filteredItem?.title}
                </button>
              ))}
          </div>
          <DialogFooter className="sm:justify-start">
            <DialogClose asChild>
              <Button type="button" variant="secondary">
                Close
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// A white rounded panel with a heading, used for each section of the page
function Section({ title, aside, children }) {
  return (
    <section className="rounded-[2rem] border border-border/70 bg-white p-6 shadow-soft sm:p-7">
      <div className="mb-5 flex items-baseline justify-between gap-3">
        <h2 className="text-xl font-extrabold tracking-tight">{title}</h2>
        {aside ? <span className="text-sm font-medium text-muted-foreground">{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}

export default StudentViewCourseDetailsPage;
