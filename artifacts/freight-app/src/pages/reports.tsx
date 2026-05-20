import { useState } from "react";
import { Layout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FileSpreadsheet, Download } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Reports() {
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [isExportingDeliveries, setIsExportingDeliveries] = useState(false);
  const [isExportingClients, setIsExportingClients] = useState(false);
  
  const { toast } = useToast();

  const handleExportDeliveries = async () => {
    try {
      setIsExportingDeliveries(true);
      const params = new URLSearchParams();
      if (fromDate) params.append("from", new Date(fromDate).toISOString());
      if (toDate) params.append("to", new Date(toDate).toISOString());
      
      const response = await fetch(`/api/reports/deliveries-excel?${params.toString()}`);
      if (!response.ok) throw new Error("Failed to export");
      
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `deliveries-report-${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      toast({ title: "Export successful" });
    } catch (error) {
      toast({ title: "Export failed", variant: "destructive" });
    } finally {
      setIsExportingDeliveries(false);
    }
  };

  const handleExportClients = async () => {
    try {
      setIsExportingClients(true);
      const response = await fetch('/api/reports/clients-excel');
      if (!response.ok) throw new Error("Failed to export");
      
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `clients-report-${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      toast({ title: "Export successful" });
    } catch (error) {
      toast({ title: "Export failed", variant: "destructive" });
    } finally {
      setIsExportingClients(false);
    }
  };

  return (
    <Layout>
      <div className="space-y-6 max-w-4xl mx-auto">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Reports & Export</h1>
          <p className="text-muted-foreground mt-1">Download your data for external analysis.</p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><FileSpreadsheet className="h-5 w-5 text-green-600" /> Deliveries Export</CardTitle>
              <CardDescription>Export your delivery history to Excel.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>From Date</Label>
                  <Input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>To Date</Label>
                  <Input type="date" value={toDate} onChange={e => setToDate(e.target.value)} />
                </div>
              </div>
              <Button 
                className="w-full" 
                onClick={handleExportDeliveries} 
                disabled={isExportingDeliveries}
              >
                <Download className="mr-2 h-4 w-4" /> 
                {isExportingDeliveries ? "Exporting..." : "Download Excel"}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><FileSpreadsheet className="h-5 w-5 text-green-600" /> Clients Export</CardTitle>
              <CardDescription>Download a complete list of your clients.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Exports all client data including contact information, address, and total deliveries count.
              </p>
              <Button 
                className="w-full" 
                variant="secondary"
                onClick={handleExportClients} 
                disabled={isExportingClients}
              >
                <Download className="mr-2 h-4 w-4" /> 
                {isExportingClients ? "Exporting..." : "Download Excel"}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </Layout>
  );
}
