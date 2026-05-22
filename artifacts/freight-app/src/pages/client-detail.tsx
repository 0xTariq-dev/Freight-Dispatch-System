import { Link, useRoute } from "wouter";
import { Layout } from "@/components/layout";
import {
  useGetClient, getGetClientQueryKey,
  useListDeliveries, getListDeliveriesQueryKey
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronRight, Mail, Phone, MapPin, Building, Calendar } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/lib/format";

export default function ClientDetail() {
  const [, params] = useRoute("/clients/:id");
  const clientId = parseInt(params?.id || "0");

  const { data: client, isLoading: clientLoading } = useGetClient(clientId, {
    query: { enabled: !!clientId, queryKey: getGetClientQueryKey(clientId) }
  });

  const { data: deliveries, isLoading: deliveriesLoading } = useListDeliveries({ clientId }, {
    query: { enabled: !!clientId, queryKey: getListDeliveriesQueryKey({ clientId }) }
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'delivered': return <Badge className="bg-green-500">مُسلَّم</Badge>;
      case 'in_transit': return <Badge className="bg-blue-500">في الطريق</Badge>;
      case 'cancelled': return <Badge variant="destructive">ملغي</Badge>;
      default: return <Badge variant="secondary">معلق</Badge>;
    }
  };

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" asChild>
            <Link href="/clients"><ChevronRight className="h-4 w-4" /></Link>
          </Button>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">ملف العميل</h1>
          </div>
        </div>

        {clientLoading ? (
          <Skeleton className="h-48 w-full" />
        ) : client ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">{client.name}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div className="flex items-center gap-3 text-muted-foreground">
                    <Mail className="h-4 w-4 flex-shrink-0" />
                    <span dir="ltr">{client.email}</span>
                  </div>
                  <div className="flex items-center gap-3 text-muted-foreground">
                    <Phone className="h-4 w-4 flex-shrink-0" />
                    <span dir="ltr">{client.phone}</span>
                  </div>
                  <div className="flex items-start gap-3 text-muted-foreground">
                    <MapPin className="h-4 w-4 mt-1 flex-shrink-0" />
                    <span>{client.address}</span>
                  </div>
                </div>
                <div className="space-y-4">
                  {client.company && (
                    <div className="flex items-center gap-3 text-muted-foreground">
                      <Building className="h-4 w-4 flex-shrink-0" />
                      <span>{client.company}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-3 text-muted-foreground">
                    <Calendar className="h-4 w-4 flex-shrink-0" />
                    <span>عميل منذ {formatDate(client.createdAt)}</span>
                  </div>
                  {client.notes && (
                    <div className="mt-4 pt-4 border-t border-border">
                      <h4 className="font-medium text-sm mb-1 text-foreground">ملاحظات</h4>
                      <p className="text-sm text-muted-foreground">{client.notes}</p>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <p>العميل غير موجود.</p>
        )}

        <h2 className="text-2xl font-bold tracking-tight mt-8">سجل الشحنات</h2>

        <Card>
          <CardContent className="p-0">
            {deliveriesLoading ? (
              <div className="p-6 space-y-4">
                {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
              </div>
            ) : deliveries?.length === 0 ? (
              <div className="text-center py-10">
                <p className="text-muted-foreground">لم يتم العثور على شحنات لهذا العميل.</p>
                <Button variant="outline" className="mt-4" asChild>
                  <Link href="/deliveries">إنشاء شحنة</Link>
                </Button>
              </div>
            ) : (
              <div className="relative w-full overflow-auto">
                <table className="w-full caption-bottom text-sm">
                  <thead className="[&_tr]:border-b">
                    <tr className="border-b transition-colors hover:bg-muted/50">
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">رقم التتبع</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">التاريخ</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">الوجهة</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">الحالة</th>
                      <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">المبلغ</th>
                    </tr>
                  </thead>
                  <tbody className="[&_tr:last-child]:border-0">
                    {deliveries?.map((delivery) => (
                      <tr key={delivery.id} className="border-b transition-colors hover:bg-muted/50">
                        <td className="p-4 align-middle font-medium">
                          <Link href={`/deliveries/${delivery.id}`} className="hover:underline text-primary">
                            {delivery.trackingNumber}
                          </Link>
                        </td>
                        <td className="p-4 align-middle">{formatDate(delivery.scheduledDate)}</td>
                        <td className="p-4 align-middle max-w-[200px] truncate">{delivery.destinationAddress}</td>
                        <td className="p-4 align-middle">{getStatusBadge(delivery.status)}</td>
                        <td className="p-4 align-middle text-left" dir="ltr">{formatCurrency(delivery.totalAmount)}</td>
                      </tr>
                    ))}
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
