import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AdminOverview from "./overview";
import AdminUsersTable from "./users-table";
import { fetchAdminUsersService, updateUserRoleService } from "@/services";

vi.mock("@/services", () => ({
  fetchAdminUsersService: vi.fn(),
  updateUserRoleService: vi.fn(),
}));

const month = (label, revenue = 0, sales = 0, signups = 0) => ({ label, year: 2026, revenue, sales, signups });

const overview = {
  users: { total: 12, students: 9, instructors: 2, admins: 1 },
  courses: { total: 4, published: 3 },
  enrollments: 20,
  completionRate: 25,
  revenue: {
    total: 300,
    averageOrderValue: 30,
    byPaymentMethod: [
      { method: "stripe", revenue: 225, sales: 6 },
      { method: "paypal", revenue: 75, sales: 4 },
    ],
  },
  orders: { total: 12, paid: 10, pending: 2, conversionRate: 83.3 },
  monthly: [month("Jun"), month("Jul"), month("Aug"), month("Sep"), month("Oct"), month("Nov", 300, 10)],
  signups: [month("Jun"), month("Jul"), month("Aug"), month("Sep"), month("Oct"), month("Nov", 0, 0, 12)],
  topCourses: [{ courseId: "c1", title: "Docker Basics", instructorName: "Ana", revenue: 200, sales: 4 }],
  topInstructors: [{ instructorId: "i1", instructorName: "Ana", revenue: 300, sales: 10, courses: 2 }],
  recentOrders: [
    { _id: "o1", userName: "Sam", courseTitle: "Docker Basics", coursePricing: "50", paymentMethod: "stripe", paymentStatus: "paid", orderDate: "2026-11-20" },
    { _id: "o2", userName: "Kim", courseTitle: "Docker Basics", coursePricing: "50", paymentMethod: "paypal", paymentStatus: "initiated", orderDate: "2026-11-21" },
  ],
};

describe("AdminOverview", () => {
  it("shows a loading state before data arrives", () => {
    const { container } = render(<AdminOverview data={null} />);
    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
  });

  it("renders KPIs, payment split, top lists and order statuses", () => {
    render(<AdminOverview data={overview} />);

    // Total revenue KPI + the top instructor's revenue
    expect(screen.getAllByText("$300.00")).toHaveLength(2);
    expect(screen.getByText("9 students · 2 instructors")).toBeInTheDocument();
    expect(screen.getByText("83.3%")).toBeInTheDocument();
    expect(screen.getByText("$225.00 · 6 sales · 75%")).toBeInTheDocument();
    expect(screen.getAllByText("Docker Basics").length).toBeGreaterThan(0);
    expect(screen.getByText("Paid")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
  });

  it("shows empty states on a new platform", () => {
    render(
      <AdminOverview
        data={{ ...overview, revenue: { ...overview.revenue, byPaymentMethod: [] }, topCourses: [], topInstructors: [], recentOrders: [] }}
      />
    );
    expect(screen.getByText("No paid orders yet.")).toBeInTheDocument();
    expect(screen.getByText("No orders yet")).toBeInTheDocument();
  });
});

describe("AdminUsersTable", () => {
  const users = [
    { _id: "me", userName: "Admin", userEmail: "admin@t.com", role: "admin", joinedAt: "2026-11-01" },
    { _id: "u2", userName: "Sam", userEmail: "sam@t.com", role: "user", joinedAt: "2026-11-02", isGoogleUser: true },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    fetchAdminUsersService.mockResolvedValue({ success: true, data: { users, total: 2, totalPages: 1 } });
  });

  it("lists users and disables changing your own role", async () => {
    render(<AdminUsersTable currentUserId="me" />);

    expect(await screen.findByText("sam@t.com")).toBeInTheDocument();
    expect(screen.getByLabelText("Role for Admin")).toBeDisabled();
    expect(screen.getByLabelText("Role for Sam")).toBeEnabled();
  });

  it("changes a role and updates the row", async () => {
    updateUserRoleService.mockResolvedValue({ success: true });
    render(<AdminUsersTable currentUserId="me" />);

    const select = await screen.findByLabelText("Role for Sam");
    await userEvent.selectOptions(select, "instructor");

    expect(updateUserRoleService).toHaveBeenCalledWith("u2", "instructor");
    expect(select).toHaveValue("instructor");
    expect(screen.getByRole("status")).toHaveTextContent("Sam is now instructor");
  });

  it("shows the server's error when a role change fails", async () => {
    updateUserRoleService.mockRejectedValue({ response: { data: { message: "You cannot change your own role" } } });
    render(<AdminUsersTable currentUserId="someone-else" />);

    await userEvent.selectOptions(await screen.findByLabelText("Role for Admin"), "user");
    expect(await screen.findByRole("status")).toHaveTextContent("You cannot change your own role");
  });

  it("searches and filters through the API", async () => {
    render(<AdminUsersTable currentUserId="me" />);
    await screen.findByText("sam@t.com");

    await userEvent.type(screen.getByLabelText("Search users"), "sam");
    await waitFor(() =>
      expect(fetchAdminUsersService).toHaveBeenLastCalledWith(expect.objectContaining({ search: "sam", page: 1 }))
    );

    await userEvent.selectOptions(screen.getByLabelText("Filter by role"), "instructor");
    await waitFor(() =>
      expect(fetchAdminUsersService).toHaveBeenLastCalledWith(expect.objectContaining({ role: "instructor" }))
    );
  });

  it("pages through results", async () => {
    fetchAdminUsersService.mockResolvedValue({ success: true, data: { users, total: 25, totalPages: 3 } });
    render(<AdminUsersTable currentUserId="me" />);
    await screen.findByText("Page 1 of 3");

    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() =>
      expect(fetchAdminUsersService).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
    );
    expect(within(screen.getByText(/Page 2 of 3/).parentElement).getByRole("button", { name: "Previous" })).toBeEnabled();
  });
});
