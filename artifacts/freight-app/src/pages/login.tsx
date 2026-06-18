import { Truck, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";

interface LoginPageProps {
  onLogin: () => void;
}

export default function LoginPage({ onLogin }: LoginPageProps) {
  return (
    <div
      className="min-h-screen flex items-center justify-center bg-background p-4"
      dir="rtl"
    >
      <div className="w-full max-w-sm text-center space-y-8">
        <div className="space-y-3">
          <div className="flex justify-center">
            <div className="bg-primary/10 rounded-2xl p-5">
              <Truck className="h-12 w-12 text-primary" />
            </div>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">مدير الشحن</h1>
          <p className="text-muted-foreground text-base">
            منصة إدارة الشحن والتوصيل
          </p>
        </div>

        <div className="bg-card border rounded-2xl p-8 shadow-sm space-y-6">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold">تسجيل الدخول</h2>
            <p className="text-muted-foreground text-sm">
              سجّل دخولك بحسابك على Replit للمتابعة
            </p>
          </div>

          <Button
            onClick={onLogin}
            size="lg"
            className="w-full text-base gap-2"
          >
            <LogIn className="h-5 w-5" />
            تسجيل الدخول عبر Replit
          </Button>

          <p className="text-xs text-muted-foreground leading-relaxed">
            إذا ظهرت لك صفحة "محجوب"، افتح التطبيق في تبويب جديد بالضغط على
            الأيقونة في أعلى نافذة المعاينة.
          </p>
        </div>
      </div>
    </div>
  );
}
