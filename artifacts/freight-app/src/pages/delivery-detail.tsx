import { Link, useRoute, useLocation } from "wouter";
import { Layout } from "@/components/layout";
import {
  useGetDelivery, getGetDeliveryQueryKey,
  useUpdateDeliveryStatus,
  useCreateReceipt
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronRight, MapPin, Truck, Calendar, Clock, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, formatDate, toAr } from "@/lib/format";

export default function DeliveryDetail() {
  const [, params] = useRoute("/deliveries/:id");
  const deliveryId = parseInt(params?.id || "0");
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: delivery, isLoading } = useGetDelivery(deliveryId, {
    query: { enabled: !!deliveryId, queryKey: getGetDeliveryQueryKey(deliveryId) }
  });

  const updateStatusMutation = useUpdateDeliveryStatus();
  const createReceiptMutation = useCreateReceipt();

  const handleStatusChange = (newStatus: string) => {
    updateStatusMutation.mutate(
      { id: deliveryId, data: { status: newStatus as any } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetDeliveryQueryKey(deliveryId) });
          toast({ title: "تم تحديث الحالة بنجاح" });
        }
      }
    );
  };

  const handleGenerateReceipt = () => {
    createReceiptMutation.mutate(
      { data: { deliveryId } },
      {
        onSuccess: (receipt) => {
          toast({ title: "تم إنشاء الإيصال بنجاح" });
          setLocation(`/receipts/${receipt.id}`);
        },
        onError: () => {
          toast({ title: "خطأ في إنشاء الإيصال", variant: "destructive" });
        }
      }
    );
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'delivered': return <Badge className="bg-green-500 text-base py-1 px-3">مُسلَّم</Badge>;
      case 'in_transit': return <Badge className="bg-blue-500 text-base py-1 px-3">في الطريق</Badge>;
      case 'cancelled': return <Badge variant="destructive" className="text-base py-1 px-3">ملغي</Badge>;
      default: return <Badge variant="secondary" className="text-base py-1 px-3">معلق</Badge>;
    }
  };

  if (isLoading) {
    return (
      <Layout>
        <div className="space-y-6">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-64 w-full" />
        </div>
      </Layout>
    );
  }

  if (!delivery) {
    return <Layout><p>الشحنة غير موجودة.</p></Layout>;
  }

  return (
    <Layout>
      <div className="space-y-6 max-w-4xl mx-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="outline" size="icon" asChild>
              <Link href="/deliveries"><ChevronRight className="h-4 w-4" /></Link>
            </Button>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">شحنة #{delivery.trackingNumber}</h1>
              <p className="text-muted-foreground flex items-center gap-2 mt-1">
                <Truck className="h-4 w-4" /> {delivery.clientName}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {getStatusBadge(delivery.status)}
            <Select
              value={delivery.status}
              onValueChange={handleStatusChange}
              disabled={updateStatusMutation.isPending}
            >
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="تحديث الحالة" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">معلق</SelectItem>
                <SelectItem value="in_transit">في الطريق</SelectItem>
                <SelectItem value="delivered">مُسلَّم</SelectItem>
                <SelectItem value="cancelled">ملغي</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">تفاصيل المسار</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-start gap-4">
                <div className="mt-1 bg-muted p-2 rounded-full"><MapPin className="h-4 w-4 text-muted-foreground" /></div>
                <div>
                  <p className="text-sm font-medium">نقطة الإرسال</p>
                  <p className="text-sm text-muted-foreground">{delivery.originAddress}</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div className="mt-1 bg-primary/10 p-2 rounded-full"><MapPin className="h-4 w-4 text-primary" /></div>
                <div>
                  <p className="text-sm font-medium">نقطة التسليم</p>
                  <p className="text-sm text-muted-foreground">{delivery.destinationAddress}</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div className="mt-1 bg-muted p-2 rounded-full"><Calendar className="h-4 w-4 text-muted-foreground" /></div>
                <div>
                  <p className="text-sm font-medium">تاريخ الجدول</p>
                  <p className="text-sm text-muted-foreground">{formatDate(delivery.scheduledDate)}</p>
                </div>
              </div>
              {delivery.deliveredAt && (
                <div className="flex items-start gap-4">
                  <div className="mt-1 bg-green-500/10 p-2 rounded-full"><Clock className="h-4 w-4 text-green-600" /></div>
                  <div>
                    <p className="text-sm font-medium">تاريخ التسليم</p>
                    <p className="text-sm text-muted-foreground">{formatDate(delivery.deliveredAt)}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">بيان الشحن</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {delivery.lineItems.map((item, idx) => (
                  <div key={idx} className="flex justify-between items-center border-b pb-2 last:border-0 last:pb-0">
                    <div>
                      <p className="font-medium text-sm">{item.itemName}</p>
                      <p className="text-xs text-muted-foreground">{toAr(item.quantity)} × {formatCurrency(item.unitPrice)}</p>
                    </div>
                    <p className="font-medium" dir="ltr">{formatCurrency(item.total)}</p>
                  </div>
                ))}
              </div>
            </CardContent>
            <CardFooter className="bg-muted/30 border-t flex justify-between items-center py-4">
              <span className="font-bold">المبلغ الإجمالي</span>
              <span className="font-bold text-xl" dir="ltr">{formatCurrency(delivery.totalAmount)}</span>
            </CardFooter>
          </Card>
        </div>

        {delivery.notes && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">ملاحظات</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground whitespace-pre-wrap">{delivery.notes}</p>
            </CardContent>
          </Card>
        )}

        <div className="flex justify-start pt-4">
          <Button onClick={handleGenerateReceipt} disabled={createReceiptMutation.isPending} size="lg">
            <FileText className="h-4 w-4 ml-2" />
            {createReceiptMutation.isPending ? "جارٍ الإنشاء..." : "إنشاء إيصال"}
          </Button>
        </div>
      </div>
    </Layout>
  );
}
