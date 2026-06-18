import { useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Truck,
  Users,
  Package,
  FileText,
  BarChart3,
  Menu,
  Activity,
  X,
  LogOut,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger, SheetClose } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useHealthCheck } from "@workspace/api-client-react";
import { useAuth } from "@workspace/replit-auth-web";

interface LayoutProps {
  children: React.ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const [location] = useLocation();
  const [open, setOpen] = useState(false);
  const { data: health } = useHealthCheck();
  const { user, logout } = useAuth();

  const navigation = [
    { name: "لوحة التحكم", href: "/", icon: BarChart3 },
    { name: "الشحنات", href: "/deliveries", icon: Truck },
    { name: "العملاء", href: "/clients", icon: Users },
    { name: "الأصناف", href: "/items", icon: Package },
    { name: "الإيصالات", href: "/receipts", icon: FileText },
    { name: "التقارير", href: "/reports", icon: BarChart3 },
  ];

  const displayName =
    user?.firstName ||
    (user?.email ? user.email.split("@")[0] : null) ||
    "المستخدم";

  const initials = displayName[0]?.toUpperCase() ?? "م";

  const UserMenu = () => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex items-center gap-2 w-full px-3 py-2 rounded-md text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent/50 transition-colors">
          {user?.profileImageUrl ? (
            <img
              src={user.profileImageUrl}
              alt={displayName}
              className="w-7 h-7 rounded-full object-cover flex-shrink-0"
            />
          ) : (
            <div className="bg-sidebar-primary/20 rounded-full w-7 h-7 flex items-center justify-center flex-shrink-0 text-sidebar-primary font-bold text-xs">
              {initials}
            </div>
          )}
          <span className="flex-1 text-right truncate">{displayName}</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" className="w-44">
        <DropdownMenuItem
          onClick={logout}
          className="text-destructive focus:text-destructive cursor-pointer"
        >
          <LogOut className="ml-2 h-4 w-4" />
          تسجيل الخروج
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="flex h-screen bg-background">
      {/* Desktop Sidebar */}
      <div className="hidden md:flex w-64 flex-col bg-sidebar border-l border-sidebar-border">
        <div className="flex h-16 items-center px-6 border-b border-sidebar-border">
          <Truck className="h-6 w-6 text-sidebar-primary ml-2" />
          <span className="text-lg font-bold text-sidebar-foreground">مدير الشحن</span>
        </div>
        <nav className="flex-1 overflow-y-auto py-4 flex flex-col justify-between">
          <ul className="space-y-1 px-3">
            {navigation.map((item) => {
              const isActive =
                location === item.href ||
                (item.href !== "/" && location.startsWith(item.href));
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

          <div className="px-3 pb-2 space-y-2 border-t border-sidebar-border pt-3">
            <div className="flex items-center gap-2 text-xs text-sidebar-foreground/60 px-3 py-1">
              <Activity className="h-3 w-3" />
              <span>النظام: {health?.status === "ok" ? "متصل" : "جارٍ الاتصال..."}</span>
            </div>
            <UserMenu />
          </div>
        </nav>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile Header */}
        <header className="md:hidden flex h-16 items-center justify-between border-b px-4 bg-background">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon">
                <Menu className="h-6 w-6" />
              </Button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="w-[280px] p-0 bg-sidebar border-l border-sidebar-border flex flex-col"
            >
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
                    const isActive =
                      location === item.href ||
                      (item.href !== "/" && location.startsWith(item.href));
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
              <div className="px-3 py-3 border-t border-sidebar-border space-y-2">
                <div className="flex items-center gap-2 text-xs text-sidebar-foreground/60 px-3 py-1">
                  <Activity className="h-3 w-3" />
                  <span>النظام: {health?.status === "ok" ? "متصل" : "جارٍ الاتصال..."}</span>
                </div>
                <div className="flex items-center gap-3 px-3 py-1.5 text-sm text-sidebar-foreground">
                  {user?.profileImageUrl ? (
                    <img
                      src={user.profileImageUrl}
                      alt={displayName}
                      className="w-7 h-7 rounded-full object-cover flex-shrink-0"
                    />
                  ) : (
                    <div className="bg-sidebar-primary/20 rounded-full w-7 h-7 flex items-center justify-center flex-shrink-0 text-sidebar-primary font-bold text-xs">
                      {initials}
                    </div>
                  )}
                  <span className="truncate text-sm">{displayName}</span>
                </div>
                <button
                  onClick={() => { setOpen(false); logout(); }}
                  className="flex items-center gap-2 w-full px-3 py-1.5 text-sm text-destructive hover:bg-destructive/10 rounded-md transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                  تسجيل الخروج
                </button>
              </div>
            </SheetContent>
          </Sheet>
          <span className="text-lg font-bold mr-3">مدير الشحن</span>
          <div className="w-10" />
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="container mx-auto p-4 md:p-8 max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
