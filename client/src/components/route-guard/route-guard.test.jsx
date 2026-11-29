import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import RouteGuard, { homeForRole } from ".";

// Renders the guard at `path` and shows which page the user actually ends up on
const visit = (path, { authenticated = true, role } = {}) => {
  const user = role ? { role } : undefined;
  const guarded = (name) => <RouteGuard authenticated={authenticated} user={user} element={<p>{name} page</p>} />;
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/auth" element={guarded("auth")} />
        <Route path="/admin" element={guarded("admin")} />
        <Route path="/instructor" element={guarded("instructor")} />
        <Route path="/home" element={guarded("home")} />
        <Route path="/courses" element={guarded("courses")} />
      </Routes>
    </MemoryRouter>
  );
};

describe("RouteGuard", () => {
  it("maps each role to its home", () => {
    expect(homeForRole("admin")).toBe("/admin");
    expect(homeForRole("instructor")).toBe("/instructor");
    expect(homeForRole("user")).toBe("/home");
    expect(homeForRole(undefined)).toBe("/home");
  });

  it("sends signed-out visitors to /auth", () => {
    visit("/admin", { authenticated: false });
    expect(screen.getByText("auth page")).toBeInTheDocument();
  });

  it.each([
    ["admin", "/admin", "admin page"],
    ["instructor", "/instructor", "instructor page"],
    ["user", "/courses", "courses page"],
  ])("lets a %s into their own area", (role, path, page) => {
    visit(path, { role });
    expect(screen.getByText(page)).toBeInTheDocument();
  });

  it.each([
    ["user", "/admin", "home page"],
    ["instructor", "/admin", "instructor page"],
    ["admin", "/courses", "admin page"],
    ["user", "/instructor", "home page"],
    ["admin", "/auth", "admin page"],
  ])("redirects a %s away from %s", (role, path, page) => {
    visit(path, { role });
    expect(screen.getByText(page)).toBeInTheDocument();
  });
});
