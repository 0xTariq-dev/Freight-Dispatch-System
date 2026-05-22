import { Layout } from "@/components/layout";
import {
  useGetDashboardStats, getGetDashboardStatsQueryKey,
  useGetRecentDeliveries, getGetRecentDeliveriesQueryKey,
  useGetRevenueByMonth, getGetRevenueByMonthQueryKey,
  useGetDeliveryStatusBreakdown, getGetDeliveryStatusBreakdownQueryKey
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Package, CheckCircle2, Clock, DollarSign } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, toAr } from "@/lib/format";

export default function Dashboard() {
  const { data: stats, isLoading: statsLoading } = useGetDashboardStats({
    query: { queryKey: getGetDashboardStatsQueryKey() }
  });

  const { data: recent, isLoading: recentLoading } = useGetRecentDeliveries({
    query: { queryKey: getGetRecentDeliveriesQueryKey() }
  });

  const { data: revenue, isLoading: revenueLoading } = useGetRevenueByMonth({
    query: { queryKey: getGetRevenueByMonthQueryKey() }
  });

  const { data: statusBreakdown, isLoading: statusLoading } = useGetDeliveryStatusBreakdown({
    query: { queryKey: getGetDeliveryStatusBreakdownQueryKey() }
  });

  const COLORS = ['#f97316', '#3b82f6', '#22c55e', '#ef4444'];

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'delivered': return <Badge className="bg-green-500">مُسلَّم</Badge>;
      case 'in_transit': return <Badge className="bg-blue-500">في الطريق</Badge>;
      case 'cancelled': return <Badge variant="destructive">ملغي</Badge>;
      default: return <Badge variant="secondary">معلق</Badge>;
    }
  };

  const pieData = [
    { name: 'معلق', value: statusBreakdown?.pending || 0 },
    { name: 'في الطريق', value: statusBreakdown?.in_transit || 0 },
    { name: 'مُسلَّم', value: statusBreakdown?.delivered || 0 },
    { name: 'ملغي', value: statusBreakdown?.cancelled || 0 },
  ];

  return (
    <Layout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">لوحة التحكم</h1>
          <p className="text-muted-foreground mt-1">نظرة عامة على عمليات الشحن.</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">إجمالي الشحنات</CardTitle>
              <Package className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {statsLoading ? <Skeleton className="h-8 w-20" /> : toAr(stats?.totalDeliveries ?? 0)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">الشحنات النشطة</CardTitle>
              <Clock className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {statsLoading ? <Skeleton className="h-8 w-20" /> : toAr(stats?.activeDeliveries ?? 0)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">مكتملة</CardTitle>
              <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {statsLoading ? <Skeleton className="h-8 w-20" /> : toAr(stats?.completedDeliveries ?? 0)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">إجمالي الإيرادات</CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {statsLoading ? <Skeleton className="h-8 w-20" /> : formatCurrency(stats?.totalRevenue ?? 0)}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
          <Card className="col-span-4">
            <CardHeader>
              <CardTitle>نظرة عامة على الإيرادات</CardTitle>
            </CardHeader>
            <CardContent className="pr-2">
              {revenueLoading ? (
                <Skeleton className="h-[300px] w-full" />
              ) : (
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={revenue}>
                      <XAxis dataKey="label" fontSize={12} tickLine={false} axisLine={false} />
                      <YAxis fontSize={12} tickLine={false} axisLine={false} tickFormatter={(v) => `${toAr(v)} ج.م`} />
                      <Tooltip
                        cursor={{ fill: 'transparent' }}
                        formatter={(value: number) => [formatCurrency(value), 'الإيراد']}
                      />
                      <Bar dataKey="revenue" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="col-span-3">
            <CardHeader>
              <CardTitle>توزيع الحالات</CardTitle>
            </CardHeader>
            <CardContent>
              {statusLoading ? (
                <Skeleton className="h-[300px] w-full" />
              ) : (
                <div className="w-full flex flex-col items-center">
                  <div className="h-[240px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={pieData}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={90}
                          paddingAngle={4}
                          dataKey="value"
                        >
                          {pieData.map((_, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value, name) => [toAr(value as number), name]} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 pb-2 text-sm text-muted-foreground">
                    {pieData.map((entry, index) => (
                      <div key={entry.name} className="flex items-center gap-1.5">
                        <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: COLORS[index] }} />
                        <span>{entry.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>أحدث الشحنات</CardTitle>
          </CardHeader>
          <CardContent>
            {recentLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : (
              <div className="relative w-full overflow-auto">
                <table className="w-full caption-bottom text-sm">
                  <thead className="[&_tr]:border-b">
                    <tr className="border-b transition-colors hover:bg-muted/50">
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">رقم التتبع</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">العميل</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">الحالة</th>
                      <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">المبلغ</th>
                    </tr>
                  </thead>
                  <tbody className="[&_tr:last-child]:border-0">
                    {recent?.map((delivery) => (
                      <tr key={delivery.id} className="border-b transition-colors hover:bg-muted/50">
                        <td className="p-4 align-middle font-medium">{delivery.trackingNumber}</td>
                        <td className="p-4 align-middle">{delivery.clientName}</td>
                        <td className="p-4 align-middle">{getStatusBadge(delivery.status)}</td>
                        <td className="p-4 align-middle text-left" dir="ltr">{formatCurrency(delivery.totalAmount)}</td>
                      </tr>
                    ))}
                    {recent?.length === 0 && (
                      <tr>
                        <td colSpan={4} className="p-8 text-center text-muted-foreground">لم يتم العثور على شحنات حديثة.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
