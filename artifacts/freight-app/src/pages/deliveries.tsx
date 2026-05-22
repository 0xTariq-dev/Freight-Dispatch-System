import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Layout } from "@/components/layout";
import {
  useListDeliveries, getListDeliveriesQueryKey,
  useCreateDelivery, useListClients, useListItems, getListClientsQueryKey, getListItemsQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Search, Plus, Trash2, Calendar as CalendarIcon, Eye } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/format";
import { format } from "date-fns";

export default function Deliveries() {
  const [, setLocation] = useLocation();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const queryParams = {
    ...(search ? { search } : {}),
    ...(statusFilter && statusFilter !== "all" ? { status: statusFilter as any } : {})
  };

  const { data: deliveries, isLoading } = useListDeliveries(queryParams, {
    query: { queryKey: getListDeliveriesQueryKey(queryParams) }
  });

  const { data: clients } = useListClients({}, {
    query: { queryKey: getListClientsQueryKey({}) }
  });

  const { data: items } = useListItems({}, {
    query: { queryKey: getListItemsQueryKey({}) }
  });

  const createMutation = useCreateDelivery();

  const [newDelivery, setNewDelivery] = useState({
    clientId: "",
    originAddress: "",
    destinationAddress: "",
    scheduledDate: format(new Date(), "yyyy-MM-dd"),
    notes: "",
    lineItems: [] as { itemId: number; quantity: number; unitPrice: number; _id: number; itemName: string }[]
  });

  const [selectedItemId, setSelectedItemId] = useState<string>("");
  const [selectedQuantity, setSelectedQuantity] = useState<number>(1);

  const addLineItem = () => {
    if (!selectedItemId || selectedQuantity <= 0) return;
    const item = items?.find(i => i.id === parseInt(selectedItemId));
    if (!item) return;
    setNewDelivery(prev => ({
      ...prev,
      lineItems: [...prev.lineItems, { itemId: item.id, itemName: item.name, quantity: selectedQuantity, unitPrice: item.unitPrice, _id: Date.now() }]
    }));
    setSelectedItemId("");
    setSelectedQuantity(1);
  };

  const removeLineItem = (id: number) => {
    setNewDelivery(prev => ({ ...prev, lineItems: prev.lineItems.filter(li => li._id !== id) }));
  };

  const onSubmit = () => {
    if (!newDelivery.clientId || !newDelivery.originAddress || !newDelivery.destinationAddress || newDelivery.lineItems.length === 0) {
      toast({ title: "خطأ في التحقق", description: "يرجى ملء جميع الحقول المطلوبة وإضافة صنف واحد على الأقل.", variant: "destructive" });
      return;
    }
    createMutation.mutate({
      data: {
        clientId: parseInt(newDelivery.clientId),
        originAddress: newDelivery.originAddress,
        destinationAddress: newDelivery.destinationAddress,
        scheduledDate: new Date(newDelivery.scheduledDate).toISOString(),
        notes: newDelivery.notes,
        lineItems: newDelivery.lineItems.map(li => ({ itemId: li.itemId, quantity: li.quantity, unitPrice: li.unitPrice }))
      }
    }, {
      onSuccess: (res) => {
        queryClient.invalidateQueries({ queryKey: getListDeliveriesQueryKey() });
        setIsDialogOpen(false);
        setNewDelivery({ clientId: "", originAddress: "", destinationAddress: "", scheduledDate: format(new Date(), "yyyy-MM-dd"), notes: "", lineItems: [] });
        toast({ title: "تم إنشاء الشحنة بنجاح" });
        setLocation(`/deliveries/${res.id}`);
      }
    });
  };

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
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">الشحنات</h1>
            <p className="text-muted-foreground mt-1">إدارة أوامر الشحن والإرسال.</p>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="w-4 h-4 ml-2" /> شحنة جديدة</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>إنشاء شحنة جديدة</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">العميل</label>
                  <Select value={newDelivery.clientId} onValueChange={(val) => setNewDelivery(prev => ({ ...prev, clientId: val }))}>
                    <SelectTrigger><SelectValue placeholder="اختر عميلاً" /></SelectTrigger>
                    <SelectContent>
                      {clients?.map(c => <SelectItem key={c.id} value={c.id.toString()}>{c.name} ({c.company || c.email})</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">عنوان الإرسال</label>
                  <Input value={newDelivery.originAddress} onChange={e => setNewDelivery(prev => ({ ...prev, originAddress: e.target.value }))} />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">عنوان التسليم</label>
                  <Input value={newDelivery.destinationAddress} onChange={e => setNewDelivery(prev => ({ ...prev, destinationAddress: e.target.value }))} />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">تاريخ الجدول</label>
                  <Input type="date" value={newDelivery.scheduledDate} onChange={e => setNewDelivery(prev => ({ ...prev, scheduledDate: e.target.value }))} />
                </div>

                <div className="border rounded-md p-4 space-y-4">
                  <h3 className="text-sm font-medium">عناصر الشحن</h3>
                  <div className="flex gap-2">
                    <Select value={selectedItemId} onValueChange={setSelectedItemId}>
                      <SelectTrigger className="flex-1"><SelectValue placeholder="اختر صنفاً" /></SelectTrigger>
                      <SelectContent>
                        {items?.map(i => <SelectItem key={i.id} value={i.id.toString()}>{i.name} — {formatCurrency(i.unitPrice)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Input type="number" min="1" className="w-24" value={selectedQuantity} onChange={e => setSelectedQuantity(parseInt(e.target.value))} />
                    <Button type="button" variant="secondary" onClick={addLineItem}>إضافة</Button>
                  </div>

                  {newDelivery.lineItems.length > 0 && (
                    <div className="space-y-2 mt-4">
                      {newDelivery.lineItems.map(li => (
                        <div key={li._id} className="flex justify-between items-center bg-muted/50 p-2 rounded text-sm">
                          <span>{li.quantity}× {li.itemName}</span>
                          <div className="flex items-center gap-4">
                            <span dir="ltr">{formatCurrency(li.quantity * li.unitPrice)}</span>
                            <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" onClick={() => removeLineItem(li._id)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                      <div className="text-right font-bold pt-2 border-t text-sm">
                        الإجمالي: {formatCurrency(newDelivery.lineItems.reduce((acc, curr) => acc + (curr.quantity * curr.unitPrice), 0))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">ملاحظات</label>
                  <Input value={newDelivery.notes} onChange={e => setNewDelivery(prev => ({ ...prev, notes: e.target.value }))} />
                </div>

                <Button className="w-full" onClick={onSubmit} disabled={createMutation.isPending}>
                  {createMutation.isPending ? "جارٍ الإنشاء..." : "إنشاء الشحنة"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute right-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="البحث برقم التتبع..."
                  className="pr-8"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="تصفية الحالة" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">جميع الحالات</SelectItem>
                  <SelectItem value="pending">معلق</SelectItem>
                  <SelectItem value="in_transit">في الطريق</SelectItem>
                  <SelectItem value="delivered">مُسلَّم</SelectItem>
                  <SelectItem value="cancelled">ملغي</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-2">
                {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
              </div>
            ) : deliveries?.length === 0 ? (
              <div className="text-center py-10">
                <p className="text-muted-foreground">لم يتم العثور على شحنات.</p>
              </div>
            ) : (
              <div className="relative w-full overflow-auto">
                <table className="w-full caption-bottom text-sm">
                  <thead className="[&_tr]:border-b">
                    <tr className="border-b transition-colors hover:bg-muted/50">
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">رقم التتبع</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">العميل</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">مجدول</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">الوجهة</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">الحالة</th>
                      <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">المبلغ</th>
                      <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">عرض</th>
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
                        <td className="p-4 align-middle">{delivery.clientName}</td>
                        <td className="p-4 align-middle text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <CalendarIcon className="h-3 w-3" />
                            {formatDate(delivery.scheduledDate)}
                          </div>
                        </td>
                        <td className="p-4 align-middle max-w-[200px] truncate">{delivery.destinationAddress}</td>
                        <td className="p-4 align-middle">{getStatusBadge(delivery.status)}</td>
                        <td className="p-4 align-middle text-left" dir="ltr">{formatCurrency(delivery.totalAmount)}</td>
                        <td className="p-4 align-middle text-left">
                          <Button variant="ghost" size="icon" asChild>
                            <Link href={`/deliveries/${delivery.id}`}><Eye className="h-4 w-4" /></Link>
                          </Button>
                        </td>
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
