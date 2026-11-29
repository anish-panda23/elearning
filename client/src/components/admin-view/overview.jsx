import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { BookOpen, DollarSign, GraduationCap, Percent, ShoppingCart, Users } from "lucide-react";
import RevenueChart from "@/components/instructor-view/dashboard/revenue-chart";

const formatMoney =(value) => `$${Number(value || 0).toFixed(2)}`;

const METHOD_LABELS = { stripe: "Card (Stripe)", paypal: "PayPal" };

// New accounts per month, drawn as simple bars (same approach as the revenue chart)
function SignupsChart({ signups = [] }) {
  const max = Math.max(...signups.map((m) => m.signups), 0);
  if (!signups.length) return <div className="h-40 animate-pulse rounded-lg bg-slate-100" />;

  return (
    <div className="flex h-40 items-end gap-3" role="img" aria-label="New sign-ups per month">
      {signups.map((m) => (
        <div key={`${m.year}-${m.label}`} className="flex flex-1 flex-col items-center gap-1">
          <span className="text-xs text-slate-500">{m.signups}</span>
          <div
            className="w-full max-w-9 rounded-t bg-sky-500"
            style={{ height: `${max ? Math.max((m.signups / max) * 100, 2) : 2}px` }}
            title={`${m.label} ${m.year}: ${m.signups} sign-ups`}
          />
          <span className="text-xs text-slate-400">{m.label}</span>
        </div>
      ))}
    </div>
  );
}

function PaymentMethodSplit({ methods = [], total = 0 }) {
  if (!methods.length) return <p className="text-sm text-muted-foreground">No paid orders yet.</p>;
  return (
    <div className="space-y-3">
      {methods.map((m) => {
        const share = total ? Math.round((m.revenue / total) * 100) : 0;
        return (
          <div key={m.method}>
            <div className="mb-1 flex justify-between text-sm">
              <span className="font-medium">{METHOD_LABELS[m.method] || m.method}</span>
              <span className="text-muted-foreground">
                {formatMoney(m.revenue)} · {m.sales} sales · {share}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-100">
              <div className="h-2 rounded-full bg-indigo-500" style={{ width: `${share}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function StatusBadge({ status }) {
  const paid = status === "paid";
  return (
    <Badge variant={paid ? "default" : "secondary"} className={paid ? "bg-emerald-600 hover:bg-emerald-600" : ""}>
      {paid ? "Paid" : "Pending"}
    </Badge>
  );
}

function AdminOverview({ data }) {
  if (!data) {
    return (
      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-100" />
        ))}
      </div>
    );
  }

  const kpis = [
    { icon: DollarSign, label: "Total revenue", value: formatMoney(data.revenue.total), note: `Avg order ${formatMoney(data.revenue.averageOrderValue)}` },
    { icon: Users, label: "Users", value: data.users.total, note: `${data.users.students} students · ${data.users.instructors} instructors` },
    { icon: BookOpen, label: "Courses", value: data.courses.total, note: `${data.courses.published} published` },
    { icon: GraduationCap, label: "Enrollments", value: data.enrollments, note: `${data.completionRate}% completed` },
    { icon: ShoppingCart, label: "Paid orders", value: data.orders.paid, note: `${data.orders.pending} not completed` },
    { icon: Percent, label: "Checkout conversion", value: `${data.orders.conversionRate}%`, note: "Paid ÷ started checkouts" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpis.map((kpi) => (
          <Card key={kpi.label}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wide text-slate-500">{kpi.label}</CardTitle>
              <kpi.icon className="h-4 w-4 text-indigo-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{kpi.value}</div>
              <p className="mt-1 text-xs text-muted-foreground">{kpi.note}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Revenue, last 6 months</CardTitle>
          </CardHeader>
          <CardContent>
            <RevenueChart monthly={data.monthly} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Revenue by payment method</CardTitle>
          </CardHeader>
          <CardContent>
            <PaymentMethodSplit methods={data.revenue.byPaymentMethod} total={data.revenue.total} />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">New sign-ups</CardTitle>
          </CardHeader>
          <CardContent>
            <SignupsChart signups={data.signups} />
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Top courses</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Course</TableHead>
                  <TableHead>Instructor</TableHead>
                  <TableHead className="text-right">Sales</TableHead>
                  <TableHead className="text-right">Revenue</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.topCourses.length ? (
                  data.topCourses.map((c) => (
                    <TableRow key={c.courseId}>
                      <TableCell className="font-medium">{c.title}</TableCell>
                      <TableCell>{c.instructorName}</TableCell>
                      <TableCell className="text-right">{c.sales}</TableCell>
                      <TableCell className="text-right">{formatMoney(c.revenue)}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={4} className="py-6 text-center text-muted-foreground">No sales yet</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top instructors</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Instructor</TableHead>
                  <TableHead className="text-right">Courses sold</TableHead>
                  <TableHead className="text-right">Revenue</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.topInstructors.length ? (
                  data.topInstructors.map((i) => (
                    <TableRow key={i.instructorId}>
                      <TableCell className="font-medium">{i.instructorName}</TableCell>
                      <TableCell className="text-right">{i.courses}</TableCell>
                      <TableCell className="text-right">{formatMoney(i.revenue)}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={3} className="py-6 text-center text-muted-foreground">No sales yet</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent orders</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recentOrders.length ? (
                  data.recentOrders.map((o) => (
                    <TableRow key={o._id}>
                      <TableCell>
                        <div className="font-medium">{o.userName}</div>
                        <div className="text-xs text-muted-foreground">
                          {o.orderDate ? new Date(o.orderDate).toLocaleDateString() : ""} · {METHOD_LABELS[o.paymentMethod] || o.paymentMethod}
                        </div>
                      </TableCell>
                      <TableCell>{o.courseTitle}</TableCell>
                      <TableCell className="text-right">{formatMoney(o.coursePricing)}</TableCell>
                      <TableCell className="text-right">
                        <StatusBadge status={o.paymentStatus} />
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={4} className="py-6 text-center text-muted-foreground">No orders yet</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default AdminOverview;
