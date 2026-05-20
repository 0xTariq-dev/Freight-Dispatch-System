import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Truck, Users, Package, FileText, BarChart3, Menu, Activity, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger, SheetClose } from "@/components/ui/sheet";
import { useHealthCheck } from "@workspace/api-client-react";

interface LayoutProps {
  children: React.ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const [location] = useLocation();
  const [open, setOpen] = useState(false);
  const { data: health } = useHealthCheck();

  const navigation = [
    { name: "لوحة التحكم", href: "/", icon: BarChart3 },
    { name: "الشحنات", href: "/deliveries", icon: Truck },
    { name: "العملاء", href: "/clients", icon: Users },
    { name: "الأصناف", href: "/items", icon: Package },
    { name: "الإيصالات", href: "/receipts", icon: FileText },
    { name: "التقارير", href: "/reports", icon: BarChart3 },
  ];

  return (
    <div className="flex h-screen bg-background">
      {/* Desktop Sidebar — sits on the right in RTL */}
      <div className="hidden md:flex w-64 flex-col bg-sidebar border-l border-sidebar-border">
        <div className="flex h-16 items-center px-6 border-b border-sidebar-border">
          <Truck className="h-6 w-6 text-sidebar-primary ml-2" />
          <span className="text-lg font-bold text-sidebar-foreground">مدير الشحن</span>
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
                    <item.icon className="ml-3 h-5 w-5 flex-shrink-0" />
                    {item.name}
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="px-6 py-4 mt-auto">
            <div className="flex items-center gap-2 text-xs text-sidebar-foreground/60">
              <Activity className="h-3 w-3" />
              <span>النظام: {health?.status === "ok" ? "متصل" : "جارٍ الاتصال..."}</span>
            </div>
          </div>
        </nav>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile Header with sheet drawer */}
        <header className="md:hidden flex h-16 items-center border-b px-4 bg-background">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon">
                <Menu className="h-6 w-6" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[280px] p-0 bg-sidebar border-l border-sidebar-border flex flex-col">
              <div className="flex h-16 items-center px-6 border-b border-sidebar-border justify-between">
                <div className="flex items-center">
                  <Truck className="h-6 w-6 text-sidebar-primary ml-2" />
                  <span className="text-lg font-bold text-sidebar-foreground">مدير الشحن</span>
                </div>
                <SheetClose asChild>
                  <Button variant="ghost" size="icon">
                    <X className="h-5 w-5 text-sidebar-foreground" />
                  </Button>
                </SheetClose>
              </div>
              <nav className="flex-1 overflow-y-auto py-4">
                <ul className="space-y-1 px-3">
                  {navigation.map((item) => {
                    const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
                    return (
                      <li key={item.name}>
                        <Link
                          href={item.href}
                          onClick={() => setOpen(false)}
                          className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                            isActive
                              ? "bg-sidebar-accent text-sidebar-accent-foreground"
                              : "text-sidebar-foreground hover:bg-sidebar-accent/50"
                          }`}
                        >
                          <item.icon className="ml-3 h-5 w-5 flex-shrink-0" />
                          {item.name}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </nav>
              <div className="px-6 py-4 border-t border-sidebar-border">
                <div className="flex items-center gap-2 text-xs text-sidebar-foreground/60">
                  <Activity className="h-3 w-3" />
                  <span>النظام: {health?.status === "ok" ? "متصل" : "جارٍ الاتصال..."}</span>
                </div>
              </div>
            </SheetContent>
          </Sheet>
          <span className="text-lg font-bold mr-3">مدير الشحن</span>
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
