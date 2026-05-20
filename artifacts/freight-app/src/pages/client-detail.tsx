import { useState } from "react";
import { Link, useRoute } from "wouter";
import { Layout } from "@/components/layout";
import { 
  useGetClient, getGetClientQueryKey,
  useListDeliveries, getListDeliveriesQueryKey
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronLeft, Mail, Phone, MapPin, Building, Calendar } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";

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
    switch(status) {
      case 'delivered': return <Badge className="bg-green-500">Delivered</Badge>;
      case 'in_transit': return <Badge className="bg-blue-500">In Transit</Badge>;
      case 'cancelled': return <Badge variant="destructive">Cancelled</Badge>;
      default: return <Badge variant="secondary">Pending</Badge>;
    }
  };

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" asChild>
            <Link href="/clients"><ChevronLeft className="h-4 w-4" /></Link>
          </Button>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Client Profile</h1>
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
                    <Mail className="h-4 w-4" />
                    <span>{client.email}</span>
                  </div>
                  <div className="flex items-center gap-3 text-muted-foreground">
                    <Phone className="h-4 w-4" />
                    <span>{client.phone}</span>
                  </div>
                  <div className="flex items-start gap-3 text-muted-foreground">
                    <MapPin className="h-4 w-4 mt-1" />
                    <span>{client.address}</span>
                  </div>
                </div>
                <div className="space-y-4">
                  {client.company && (
                    <div className="flex items-center gap-3 text-muted-foreground">
                      <Building className="h-4 w-4" />
                      <span>{client.company}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-3 text-muted-foreground">
                    <Calendar className="h-4 w-4" />
                    <span>Client since {format(new Date(client.createdAt), 'MMM d, yyyy')}</span>
                  </div>
                  {client.notes && (
                    <div className="mt-4 pt-4 border-t border-border">
                      <h4 className="font-medium text-sm mb-1 text-foreground">Notes</h4>
                      <p className="text-sm text-muted-foreground">{client.notes}</p>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <p>Client not found.</p>
        )}

        <h2 className="text-2xl font-bold tracking-tight mt-8">Delivery History</h2>
        
        <Card>
          <CardContent className="p-0">
            {deliveriesLoading ? (
              <div className="p-6 space-y-4">
                {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
              </div>
            ) : deliveries?.length === 0 ? (
              <div className="text-center py-10">
                <p className="text-muted-foreground">No deliveries found for this client.</p>
                <Button variant="outline" className="mt-4" asChild>
                  <Link href="/deliveries">Create Delivery</Link>
                </Button>
              </div>
            ) : (
              <div className="relative w-full overflow-auto">
                <table className="w-full caption-bottom text-sm">
                  <thead className="[&_tr]:border-b">
                    <tr className="border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted">
                      <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Tracking Number</th>
                      <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Date</th>
                      <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Destination</th>
                      <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Status</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="[&_tr:last-child]:border-0">
                    {deliveries?.map((delivery) => (
                      <tr key={delivery.id} className="border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted">
                        <td className="p-4 align-middle font-medium">
                          <Link href={`/deliveries/${delivery.id}`} className="hover:underline text-primary">
                            {delivery.trackingNumber}
                          </Link>
                        </td>
                        <td className="p-4 align-middle">{format(new Date(delivery.scheduledDate), 'MMM d, yyyy')}</td>
                        <td className="p-4 align-middle max-w-[200px] truncate">{delivery.destinationAddress}</td>
                        <td className="p-4 align-middle">{getStatusBadge(delivery.status)}</td>
                        <td className="p-4 align-middle text-right">${delivery.totalAmount.toFixed(2)}</td>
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
