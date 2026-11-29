import { useContext, useEffect, useState } from "react";
import { LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AuthContext } from "@/context/auth-context";
import { fetchAdminOverviewService } from "@/services";
import AdminOverview from "@/components/admin-view/overview";
import AdminUsersTable from "@/components/admin-view/users-table";

function AdminDashboardPage() {
  const { auth, resetCredentials } = useContext(AuthContext);
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState("");

  async function loadOverview() {
    setError("");
    try {
      const response = await fetchAdminOverviewService();
      if (response?.success) setOverview(response.data);
      else setError("Could not load platform stats.");
    } catch {
      setError("Could not load platform stats.");
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  function handleLogout() {
    resetCredentials();
    sessionStorage.clear();
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-indigo-600" />
            <div>
              <h1 className="text-lg font-bold leading-tight">Admin dashboard</h1>
              <p className="text-xs text-muted-foreground">Signed in as {auth?.user?.userName}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={loadOverview} className="gap-1">
              <RefreshCw className="h-4 w-4" /> Refresh
            </Button>
            <Button variant="ghost" size="sm" onClick={handleLogout} className="gap-1">
              <LogOut className="h-4 w-4" /> Log out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        <Tabs defaultValue="overview">
          <TabsList>
            <TabsTrigger value="overview">Insights</TabsTrigger>
            <TabsTrigger value="users">Users</TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="mt-4">
            {error ? <p className="text-sm text-red-600">{error}</p> : <AdminOverview data={overview} />}
          </TabsContent>
          <TabsContent value="users" className="mt-4">
            <AdminUsersTable currentUserId={auth?.user?._id} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

export default AdminDashboardPage;
