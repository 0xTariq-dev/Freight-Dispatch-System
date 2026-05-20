import { Link, useLocation } from "wouter";
import { Truck, Users, Package, FileText, BarChart3, Menu, Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHealthCheck } from "@workspace/api-client-react";

interface LayoutProps {
  children: React.ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const [location] = useLocation();
  const { data: health } = useHealthCheck();

  const navigation = [
    { name: "Dashboard", href: "/", icon: BarChart3 },
    { name: "Deliveries", href: "/deliveries", icon: Truck },
    { name: "Clients", href: "/clients", icon: Users },
    { name: "Items", href: "/items", icon: Package },
    { name: "Receipts", href: "/receipts", icon: FileText },
    { name: "Reports", href: "/reports", icon: BarChart3 },
  ];

  return (
    <div className="flex h-screen bg-background">
      {/* Sidebar */}
      <div className="hidden md:flex w-64 flex-col bg-sidebar border-r border-sidebar-border">
        <div className="flex h-16 items-center px-6 border-b border-sidebar-border">
          <Truck className="h-6 w-6 text-sidebar-primary mr-2" />
          <span className="text-lg font-bold text-sidebar-foreground">Freight Manager</span>
        </div>
        <nav className="flex-1 overflow-y-auto py-4 flex flex-col justify-between">
          <ul className="space-y-1 px-3">
            {navigation.map((item) => {
              const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
              return (
                <li key={item.name}>
                  <Link
                    href={item.href}
                    className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                      isActive
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-sidebar-foreground hover:bg-sidebar-accent/50"
                    }`}
                  >
                    <item.icon className="mr-3 h-5 w-5 flex-shrink-0" />
                    {item.name}
                  </Link>
                </li>
              );
            })}
          </ul>
          
          <div className="px-6 py-4 mt-auto">
            <div className="flex items-center gap-2 text-xs text-sidebar-foreground/60">
              <Activity className="h-3 w-3" />
              <span>System: {health?.status === "ok" ? "Online" : "Connecting..."}</span>
            </div>
          </div>
        </nav>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="md:hidden flex h-16 items-center border-b px-4 bg-background">
          <Button variant="ghost" size="icon" className="-ml-2 mr-2">
            <Menu className="h-6 w-6" />
          </Button>
          <span className="text-lg font-bold">Freight Manager</span>
        </header>
        <main className="flex-1 overflow-y-auto">
          <div className="container mx-auto p-4 md:p-8 max-w-7xl">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
