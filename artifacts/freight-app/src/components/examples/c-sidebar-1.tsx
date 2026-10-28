import { useState, type FocusEvent, type MouseEvent } from 'react';
import { Link } from 'wouter';
import type { LucideIcon } from 'lucide-react';
import { LogOut, Truck } from 'lucide-react';
import { Button } from '@workspace/askolo-design-system/components/reui/ui/button';

export type SidebarRoute = {
  key: string;
  path: string;
  label: string;
  icon: LucideIcon;
};

type C1SidebarProps = {
  routes: SidebarRoute[];
  current: string;
  mobileOpen: boolean;
  logout: () => void;
  onNavigate: () => void;
};

export function C1Sidebar({
  routes,
  current,
  mobileOpen,
  logout,
  onNavigate,
}: C1SidebarProps) {
  const [hovered, setHovered] = useState(false);
  const expanded = hovered || mobileOpen;

  function onPointerEnter() {
    if (window.matchMedia('(min-width: 761px)').matches) setHovered(true);
  }

  function onPointerLeave(event: MouseEvent<HTMLElement>) {
    if (event.currentTarget.contains(document.activeElement)) return;
    setHovered(false);
  }

  function onBlur(event: FocusEvent<HTMLElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setHovered(false);
    }
  }

  return (
    <aside
      className={`sidebar ${expanded ? 'sidebar-expanded' : 'sidebar-collapsed'} ${mobileOpen ? 'sidebar-open' : ''}`}
      onMouseEnter={onPointerEnter}
      onMouseLeave={onPointerLeave}
      onFocusCapture={() => setHovered(true)}
      onBlurCapture={onBlur}
      aria-label="التنقل الرئيسي"
    >
      <Link
        href="/"
        className="sidebar-brand"
        onClick={onNavigate}
        aria-label="فريت مانجر — نظرة عامة"
        title="فريت مانجر"
      >
        <span className="brand-symbol"><Truck size={20} aria-hidden="true" /></span>
        <span className="sidebar-brand-copy">فريت مانجر<small>مركز العمليات</small></span>
      </Link>
      <div className="side-section-label">القائمة الرئيسية</div>
      <nav id="primary-navigation" className="side-nav">
        {routes.map(({ key, path, label, icon: Icon }) => (
          <Link
            key={key}
            href={path}
            onClick={onNavigate}
            aria-current={current === label ? 'page' : undefined}
            aria-label={!expanded ? label : undefined}
            title={!expanded ? label : undefined}
            className={`side-link ${current === label ? 'active' : ''}`}
            data-testid={`link-nav-${key}`}
          >
            <Icon size={18} aria-hidden="true" />
            <span className="side-link-copy">{label}</span>
          </Link>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-note" title="حالة النظام: الخدمات تعمل بشكل طبيعي">
          <span className="note-dot" aria-hidden="true" />
          <div className="sidebar-note-copy"><strong>حالة النظام</strong><small>الخدمات تعمل بشكل طبيعي</small></div>
          <span className="sr-only">الخدمات تعمل بشكل طبيعي</span>
        </div>
        <Button
          type="button"
          variant="ghost"
          className="side-link logout-link"
          onClick={logout}
          aria-label={!expanded ? 'تسجيل الخروج' : undefined}
          title={!expanded ? 'تسجيل الخروج' : undefined}
          data-testid="button-logout"
        >
          <LogOut size={18} aria-hidden="true" />
          <span className="side-link-copy">تسجيل الخروج</span>
        </Button>
      </div>
    </aside>
  );
}
