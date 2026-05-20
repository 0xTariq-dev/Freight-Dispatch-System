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
import { ChevronLeft, MapPin, Truck, Calendar, Clock, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";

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
          toast({ title: "Status updated successfully" });
        }
      }
    );
  };

  const handleGenerateReceipt = () => {
    createReceiptMutation.mutate(
      { data: { deliveryId } },
      {
        onSuccess: (receipt) => {
          toast({ title: "Receipt generated successfully" });
          setLocation(`/receipts/${receipt.id}`);
        },
        onError: () => {
          toast({ title: "Error generating receipt", variant: "destructive" });
        }
      }
    );
  };

  const getStatusBadge = (status: string) => {
    switch(status) {
      case 'delivered': return <Badge className="bg-green-500 text-base py-1 px-3">Delivered</Badge>;
      case 'in_transit': return <Badge className="bg-blue-500 text-base py-1 px-3">In Transit</Badge>;
      case 'cancelled': return <Badge variant="destructive" className="text-base py-1 px-3">Cancelled</Badge>;
      default: return <Badge variant="secondary" className="text-base py-1 px-3">Pending</Badge>;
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
    return <Layout><p>Delivery not found.</p></Layout>;
  }

  return (
    <Layout>
      <div className="space-y-6 max-w-4xl mx-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="outline" size="icon" asChild>
              <Link href="/deliveries"><ChevronLeft className="h-4 w-4" /></Link>
            </Button>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Delivery #{delivery.trackingNumber}</h1>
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
                <SelectValue placeholder="Update Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="in_transit">In Transit</SelectItem>
                <SelectItem value="delivered">Delivered</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Route Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-start gap-4">
                <div className="mt-1 bg-muted p-2 rounded-full"><MapPin className="h-4 w-4 text-muted-foreground" /></div>
                <div>
                  <p className="text-sm font-medium">Origin</p>
                  <p className="text-sm text-muted-foreground">{delivery.originAddress}</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div className="mt-1 bg-primary/10 p-2 rounded-full"><MapPin className="h-4 w-4 text-primary" /></div>
                <div>
                  <p className="text-sm font-medium">Destination</p>
                  <p className="text-sm text-muted-foreground">{delivery.destinationAddress}</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div className="mt-1 bg-muted p-2 rounded-full"><Calendar className="h-4 w-4 text-muted-foreground" /></div>
                <div>
                  <p className="text-sm font-medium">Scheduled Date</p>
                  <p className="text-sm text-muted-foreground">{format(new Date(delivery.scheduledDate), "MMMM d, yyyy")}</p>
                </div>
              </div>
              {delivery.deliveredAt && (
                <div className="flex items-start gap-4">
                  <div className="mt-1 bg-green-500/10 p-2 rounded-full"><Clock className="h-4 w-4 text-green-600" /></div>
                  <div>
                    <p className="text-sm font-medium">Delivered At</p>
                    <p className="text-sm text-muted-foreground">{format(new Date(delivery.deliveredAt), "MMMM d, yyyy HH:mm")}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Cargo Manifest</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {delivery.lineItems.map((item, idx) => (
                  <div key={idx} className="flex justify-between items-center border-b pb-2 last:border-0 last:pb-0">
                    <div>
                      <p className="font-medium text-sm">{item.itemName}</p>
                      <p className="text-xs text-muted-foreground">{item.quantity} x ${item.unitPrice.toFixed(2)}</p>
                    </div>
                    <p className="font-medium">${item.total.toFixed(2)}</p>
                  </div>
                ))}
              </div>
            </CardContent>
            <CardFooter className="bg-muted/30 border-t flex justify-between items-center py-4">
              <span className="font-bold">Total Amount</span>
              <span className="font-bold text-xl">${delivery.totalAmount.toFixed(2)}</span>
            </CardFooter>
          </Card>
        </div>

        {delivery.notes && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Notes</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground whitespace-pre-wrap">{delivery.notes}</p>
            </CardContent>
          </Card>
        )}

        <div className="flex justify-end pt-4">
          <Button onClick={handleGenerateReceipt} disabled={createReceiptMutation.isPending} size="lg">
            <FileText className="h-4 w-4 mr-2" />
            {createReceiptMutation.isPending ? "Generating..." : "Generate Receipt"}
          </Button>
        </div>
      </div>
    </Layout>
  );
}
