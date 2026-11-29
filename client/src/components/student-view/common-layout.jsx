import { Outlet, matchPath, useLocation } from "react-router-dom";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import StudentViewCommonHeader from "./header";
import StudentViewFooter from "./footer";
import { AICourseAssistantWidget } from "@/components/AICourseAssistantWidget";

function StudentViewCommonLayout() {
  const location = useLocation();
  const isPlayer = location.pathname.includes("course-progress");
  // On a course details page, tell the AI which course it is, so it can search that course's notes
  const detailsMatch = matchPath("/course/details/:id", location.pathname);

  return (
    <div className="flex min-h-screen flex-col relative">
      {!isPlayer ? <StudentViewCommonHeader /> : null}
      <div className="flex-1">
        {/* Keeps header/footer visible while a lazy page chunk loads */}
        <Suspense fallback={<Skeleton className="m-8 h-64" />}>
          <Outlet />
        </Suspense>
      </div>
      {!isPlayer ? <StudentViewFooter /> : null}
      {/* The lecture player renders its own widget with the course and lecture, so skip this one there */}
      {!isPlayer && <AICourseAssistantWidget courseId={detailsMatch?.params.id} />}
    </div>
  );
}

export default StudentViewCommonLayout;

