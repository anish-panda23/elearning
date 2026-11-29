import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import StudentProvider from "@/context/student-context";
import { AuthContext } from "@/context/auth-context";
import StudentViewCoursesPage from ".";
import { fetchStudentViewCourseListService } from "@/services";

vi.mock("@/services", () => ({
  fetchStudentViewCourseListService: vi.fn(),
  checkCoursePurchaseInfoService: vi.fn(),
}));

const course = (id, title, extra = {}) => ({
  _id: id,
  title,
  instructorName: "Ana",
  pricing: 30,
  level: "beginner",
  category: "web-development",
  primaryLanguage: "english",
  curriculum: [{}, {}],
  studentCount: 5,
  averageRating: 4.5,
  reviewCount: 2,
  ...extra,
});

const response = (data, facets = { category: { "web-development": data.length }, level: { beginner: data.length }, price: {}, primaryLanguage: {} }) => ({
  success: true,
  total: data.length,
  facets,
  data,
});

// Shows the current URL so tests can assert what the page wrote there
function LocationProbe() {
  const location = useLocation();
  return <output data-testid="url">{location.search}</output>;
}

const renderPage = (url = "/courses") =>
  render(
    <AuthContext.Provider value={{ auth: { user: { _id: "u1" } } }}>
      <StudentProvider>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route
              path="/courses"
              element={
                <>
                  <StudentViewCoursesPage />
                  <LocationProbe />
                </>
              }
            />
          </Routes>
        </MemoryRouter>
      </StudentProvider>
    </AuthContext.Provider>
  );

const lastApiQuery = () => fetchStudentViewCourseListService.mock.calls.at(-1)[0];

describe("course catalog page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchStudentViewCourseListService.mockResolvedValue(
      response([course("1", "React Basics"), course("2", "Free CSS", { pricing: 0, reviewCount: 0 })])
    );
  });

  it("shows courses with rating, price and facet counts", async () => {
    renderPage();

    expect(await screen.findByText("React Basics")).toBeInTheDocument();
    expect(screen.getByText("2 courses")).toBeInTheDocument();
    const freeCard = screen.getByRole("button", { name: /Free CSS/ });
    expect(within(freeCard).getByText("Free")).toBeInTheDocument();
    expect(within(freeCard).getByText("No ratings yet")).toBeInTheDocument();
    expect(screen.getByText("4.5")).toBeInTheDocument();
    expect(lastApiQuery()).toBe("sortBy=popular");
  });

  it("restores filters from a shared link", async () => {
    renderPage("/courses?level=advanced&price=free&sort=rating");
    await screen.findByText("React Basics");

    expect(lastApiQuery()).toBe("level=advanced&price=free&sortBy=rating");
    await userEvent.click(screen.getByRole("button", { name: "Level filter" }));
    expect(screen.getByRole("checkbox", { name: "Advanced" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Remove Free" })).toBeInTheDocument();
  });

  it("puts a ticked filter in the URL and removes it from its chip", async () => {
    renderPage();
    await screen.findByText("React Basics");

    await userEvent.click(screen.getByRole("button", { name: "Level filter" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Beginner" }));
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent("?level=beginner"));
    expect(lastApiQuery()).toBe("level=beginner&sortBy=popular");

    await userEvent.click(screen.getByRole("button", { name: "Remove Beginner" }));
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent(/^$/));
  });

  it("searches after typing pauses, switching to Best match", async () => {
    renderPage();
    await screen.findByText("React Basics");

    await userEvent.type(screen.getByLabelText("Search courses"), "react");
    await waitFor(() => expect(lastApiQuery()).toBe("q=react&sortBy=relevance"));
    // One request for the whole word, not one per letter
    expect(fetchStudentViewCourseListService.mock.calls.filter(([q]) => q.includes("q=")).length).toBe(1);
    expect(screen.getByRole("option", { name: "Best match" })).toBeInTheDocument();
  });

  it("changes the sort order", async () => {
    renderPage();
    await screen.findByText("React Basics");

    await userEvent.selectOptions(screen.getByLabelText("Sort courses"), "price-hightolow");
    await waitFor(() => expect(lastApiQuery()).toBe("sortBy=price-hightolow"));
    expect(screen.queryByRole("option", { name: "Best match" })).not.toBeInTheDocument();
  });

  it("offers to clear everything when nothing matches", async () => {
    fetchStudentViewCourseListService.mockResolvedValue(response([]));
    renderPage("/courses?level=advanced&q=rust");

    const empty = await screen.findByText("No courses match");
    expect(within(empty.parentElement).getByText(/Nothing found for “rust”/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Clear search and filters" }));
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent(/^$/));
  });

  it("shows an error with a retry button", async () => {
    fetchStudentViewCourseListService.mockRejectedValueOnce(new Error("down"));
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("React Basics")).toBeInTheDocument();
  });
});
