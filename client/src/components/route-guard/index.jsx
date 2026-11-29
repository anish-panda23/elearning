import { Navigate, useLocation } from "react-router-dom";
import { Fragment } from "react";

// Each role has one area of the app; anything outside it redirects to that area's home
export const homeForRole = (role) =>
  role === "admin" ? "/admin" : role === "instructor" ? "/instructor" : "/home";

const areaOf = (pathname) =>
  pathname.startsWith("/admin") ? "admin" : pathname.includes("instructor") ? "instructor" : "student";

const areaForRole = (role) => (role === "admin" ? "admin" : role === "instructor" ? "instructor" : "student");

function RouteGuard({ authenticated, user, element }) {
  const { pathname } = useLocation();
  const onAuthPage = pathname.includes("/auth");

  if (!authenticated) {
    return onAuthPage ? <Fragment>{element}</Fragment> : <Navigate to="/auth" />;
  }

  // The server enforces roles on every API call too; this only keeps the UI consistent
  if (onAuthPage || areaOf(pathname) !== areaForRole(user?.role)) {
    return <Navigate to={homeForRole(user?.role)} />;
  }

  return <Fragment>{element}</Fragment>;
}

export default RouteGuard;
