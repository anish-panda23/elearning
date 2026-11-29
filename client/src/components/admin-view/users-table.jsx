import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { fetchAdminUsersService, updateUserRoleService } from "@/services";

const ROLES = [
  { value: "user", label: "Student" },
  { value: "instructor", label: "Instructor" },
  { value: "admin", label: "Admin" },
];
const PAGE_SIZE = 10;

const selectClass = "h-9 rounded-md border border-input bg-background px-2 text-sm";

function AdminUsersTable({ currentUserId }) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ users: [], total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  // Wait until typing pauses before searching, so each keystroke isn't an API call
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetchAdminUsersService({ search: query, role, page, limit: PAGE_SIZE });
      if (response?.success) setResult(response.data);
    } catch {
      setMessage("Could not load users.");
    } finally {
      setLoading(false);
    }
  }, [query, role, page]);

  useEffect(() => {
    load();
  }, [load]);

  async function changeRole(user, newRole) {
    setMessage("");
    try {
      const response = await updateUserRoleService(user._id, newRole);
      if (response?.success) {
        setResult((prev) => ({
          ...prev,
          users: prev.users.map((u) => (u._id === user._id ? { ...u, role: newRole } : u)),
        }));
        setMessage(`${user.userName} is now ${ROLES.find((r) => r.value === newRole)?.label.toLowerCase()}. It applies on their next sign-in.`);
      }
    } catch (e) {
      setMessage(e?.response?.data?.message || "Could not change the role.");
    }
  }

  return (
    <Card>
      <CardHeader className="space-y-4">
        <CardTitle className="text-base">Users ({result.total})</CardTitle>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            placeholder="Search by name or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search users"
            className="sm:max-w-xs"
          />
          <select
            className={selectClass}
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by role"
          >
            <option value="">All roles</option>
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        {message && <p className="text-sm text-slate-600" role="status">{message}</p>}
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Sign-in</TableHead>
              <TableHead className="text-right">Role</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && !result.users.length ? (
              <TableRow>
                <TableCell colSpan={5} className="py-6 text-center text-muted-foreground">Loading…</TableCell>
              </TableRow>
            ) : result.users.length ? (
              result.users.map((u) => (
                <TableRow key={u._id}>
                  <TableCell className="font-medium">{u.userName}</TableCell>
                  <TableCell>{u.userEmail}</TableCell>
                  <TableCell>{u.joinedAt ? new Date(u.joinedAt).toLocaleDateString() : "—"}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {u.isGoogleUser ? "Google" : "Password"}
                    {u.isTwoFactorEnabled ? " · 2FA" : ""}
                  </TableCell>
                  <TableCell className="text-right">
                    <select
                      className={selectClass}
                      value={u.role || "user"}
                      onChange={(e) => changeRole(u, e.target.value)}
                      // Changing your own role could lock you out of this page
                      disabled={u._id === currentUserId}
                      aria-label={`Role for ${u.userName}`}
                    >
                      {ROLES.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5} className="py-6 text-center text-muted-foreground">No users match.</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        {result.totalPages > 1 && (
          <div className="flex items-center justify-end gap-2 border-t p-3 text-sm">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <span>
              Page {page} of {result.totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= result.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default AdminUsersTable;
