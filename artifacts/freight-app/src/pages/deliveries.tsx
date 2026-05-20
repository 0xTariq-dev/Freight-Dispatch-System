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

  // Form State for new delivery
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
      lineItems: [
        ...prev.lineItems,
        {
          itemId: item.id,
          itemName: item.name,
          quantity: selectedQuantity,
          unitPrice: item.unitPrice,
          _id: Date.now()
        }
      ]
    }));
    setSelectedItemId("");
    setSelectedQuantity(1);
  };

  const removeLineItem = (id: number) => {
    setNewDelivery(prev => ({
      ...prev,
      lineItems: prev.lineItems.filter(li => li._id !== id)
    }));
  };

  const onSubmit = () => {
    if (!newDelivery.clientId || !newDelivery.originAddress || !newDelivery.destinationAddress || newDelivery.lineItems.length === 0) {
      toast({ title: "Validation Error", description: "Please fill all required fields and add at least one item.", variant: "destructive" });
      return;
    }

    createMutation.mutate({
      data: {
        clientId: parseInt(newDelivery.clientId),
        originAddress: newDelivery.originAddress,
        destinationAddress: newDelivery.destinationAddress,
        scheduledDate: new Date(newDelivery.scheduledDate).toISOString(),
        notes: newDelivery.notes,
        lineItems: newDelivery.lineItems.map(li => ({
          itemId: li.itemId,
          quantity: li.quantity,
          unitPrice: li.unitPrice
        }))
      }
    }, {
      onSuccess: (res) => {
        queryClient.invalidateQueries({ queryKey: getListDeliveriesQueryKey() });
        setIsDialogOpen(false);
        setNewDelivery({
          clientId: "", originAddress: "", destinationAddress: "", scheduledDate: format(new Date(), "yyyy-MM-dd"), notes: "", lineItems: []
        });
        toast({ title: "Delivery created successfully" });
        setLocation(`/deliveries/${res.id}`);
      }
    });
  };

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
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Deliveries</h1>
            <p className="text-muted-foreground mt-1">Manage freight and dispatch orders.</p>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="w-4 h-4 mr-2" /> New Delivery</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Create New Delivery</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Client</label>
                  <Select value={newDelivery.clientId} onValueChange={(val) => setNewDelivery(prev => ({...prev, clientId: val}))}>
                    <SelectTrigger><SelectValue placeholder="Select a client" /></SelectTrigger>
                    <SelectContent>
                      {clients?.map(c => <SelectItem key={c.id} value={c.id.toString()}>{c.name} ({c.company || c.email})</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Origin Address</label>
                  <Input value={newDelivery.originAddress} onChange={e => setNewDelivery(prev => ({...prev, originAddress: e.target.value}))} />
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Destination Address</label>
                  <Input value={newDelivery.destinationAddress} onChange={e => setNewDelivery(prev => ({...prev, destinationAddress: e.target.value}))} />
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Scheduled Date</label>
                  <Input type="date" value={newDelivery.scheduledDate} onChange={e => setNewDelivery(prev => ({...prev, scheduledDate: e.target.value}))} />
                </div>

                <div className="border rounded-md p-4 space-y-4">
                  <h3 className="text-sm font-medium">Line Items</h3>
                  <div className="flex gap-2">
                    <Select value={selectedItemId} onValueChange={setSelectedItemId}>
                      <SelectTrigger className="flex-1"><SelectValue placeholder="Select item" /></SelectTrigger>
                      <SelectContent>
                        {items?.map(i => <SelectItem key={i.id} value={i.id.toString()}>{i.name} - ${i.unitPrice}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Input type="number" min="1" className="w-24" value={selectedQuantity} onChange={e => setSelectedQuantity(parseInt(e.target.value))} />
                    <Button type="button" variant="secondary" onClick={addLineItem}>Add</Button>
                  </div>
                  
                  {newDelivery.lineItems.length > 0 && (
                    <div className="space-y-2 mt-4">
                      {newDelivery.lineItems.map(li => (
                        <div key={li._id} className="flex justify-between items-center bg-muted/50 p-2 rounded text-sm">
                          <span>{li.quantity}x {li.itemName}</span>
                          <div className="flex items-center gap-4">
                            <span>${(li.quantity * li.unitPrice).toFixed(2)}</span>
                            <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" onClick={() => removeLineItem(li._id)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                      <div className="text-right font-bold pt-2 border-t text-sm">
                        Total: ${newDelivery.lineItems.reduce((acc, curr) => acc + (curr.quantity * curr.unitPrice), 0).toFixed(2)}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Notes</label>
                  <Input value={newDelivery.notes} onChange={e => setNewDelivery(prev => ({...prev, notes: e.target.value}))} />
                </div>

                <Button className="w-full" onClick={onSubmit} disabled={createMutation.isPending}>
                  {createMutation.isPending ? "Creating..." : "Create Delivery"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search tracking #..."
                  className="pl-8"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Filter Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="in_transit">In Transit</SelectItem>
                  <SelectItem value="delivered">Delivered</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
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
                <p className="text-muted-foreground">No deliveries found.</p>
              </div>
            ) : (
              <div className="relative w-full overflow-auto">
                <table className="w-full caption-bottom text-sm">
                  <thead className="[&_tr]:border-b">
                    <tr className="border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted">
                      <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Tracking Number</th>
                      <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Client</th>
                      <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Scheduled</th>
                      <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Destination</th>
                      <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Status</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">Amount</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">Action</th>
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
                        <td className="p-4 align-middle">{delivery.clientName}</td>
                        <td className="p-4 align-middle text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <CalendarIcon className="h-3 w-3" />
                            {format(new Date(delivery.scheduledDate), "MMM d, yyyy")}
                          </div>
                        </td>
                        <td className="p-4 align-middle max-w-[200px] truncate">{delivery.destinationAddress}</td>
                        <td className="p-4 align-middle">{getStatusBadge(delivery.status)}</td>
                        <td className="p-4 align-middle text-right">${delivery.totalAmount.toFixed(2)}</td>
                        <td className="p-4 align-middle text-right">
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
