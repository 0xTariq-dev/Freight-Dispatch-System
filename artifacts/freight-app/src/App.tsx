import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useEffect } from "react";
import NotFound from "@/pages/not-found";
import Dashboard from "@/pages/dashboard";
import Clients from "@/pages/clients";
import ClientDetail from "@/pages/client-detail";
import Items from "@/pages/items";
import Deliveries from "@/pages/deliveries";
import DeliveryDetail from "@/pages/delivery-detail";
import Receipts from "@/pages/receipts";
import ReceiptDetail from "@/pages/receipt-detail";
import Reports from "@/pages/reports";
import Login from "@/pages/login";
import ChangePassword from "@/pages/change-password";
import { AuthProvider, useAuth } from "@/lib/auth";

const queryClient = new QueryClient();

function AppInner() {
  const { user, isLoading } = useAuth();
  const [location, setLocation] = useLocation();

  useEffect(() => {
    if (isLoading) return;

    const isLoginPage = location === "/login";
    const isChangePwPage = location === "/change-password";

    if (!user && !isLoginPage) {
      setLocation("/login");
    } else if (user?.mustChangePassword && !isChangePwPage) {
      setLocation("/change-password");
    } else if (user && !user.mustChangePassword && isLoginPage) {
      setLocation("/");
    }
  }, [user, isLoading, location, setLocation]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/change-password" component={ChangePassword} />
      <Route path="/" component={Dashboard} />
      <Route path="/clients" component={Clients} />
      <Route path="/clients/:id" component={ClientDetail} />
      <Route path="/items" component={Items} />
      <Route path="/deliveries" component={Deliveries} />
      <Route path="/deliveries/:id" component={DeliveryDetail} />
      <Route path="/receipts" component={Receipts} />
      <Route path="/receipts/:id" component={ReceiptDetail} />
      <Route path="/reports" component={Reports} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthProvider>
            <AppInner />
          </AuthProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
