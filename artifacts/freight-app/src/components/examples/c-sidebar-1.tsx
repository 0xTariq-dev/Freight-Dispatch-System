import { useState, type FocusEvent } from 'react';
import { Link } from 'wouter';
import type { LucideIcon } from 'lucide-react';
import { LogOut, Pin, PinOff, Truck } from 'lucide-react';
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
  pinned: boolean;
  logout: () => void;
  onNavigate: () => void;
  onTogglePinned: () => void;
};

export function C1Sidebar({
  routes,
  current,
  mobileOpen,
  pinned,
  logout,
  onNavigate,
  onTogglePinned,
}: C1SidebarProps) {
  const [hovered, setHovered] = useState(false);
  const expanded = pinned || hovered || mobileOpen;

  function onPointerEnter() {
    if (window.matchMedia('(min-width: 761px)').matches) setHovered(true);
  }

  function onPointerLeave() {
    setHovered(false);
  }

  function togglePinned() {
    if (pinned) setHovered(false);
    onTogglePinned();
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
      <div className="sidebar-brand-row">
        <div className="sidebar-brand-actions">
          <Button
            type="button"
            variant="ghost"
            className="sidebar-brand-toggle"
            onClick={togglePinned}
            aria-label={pinned ? 'طي القائمة الجانبية' : 'تثبيت القائمة الجانبية'}
            aria-expanded={expanded}
            aria-pressed={pinned}
            title={pinned ? 'طي القائمة الجانبية' : 'تثبيت القائمة الجانبية'}
            data-testid="button-sidebar-toggle"
          >
            <span className={`brand-symbol ${pinned ? 'brand-symbol-pinned' : ''}`}>
              <Truck className="brand-toggle-icon" size={20} aria-hidden="true" />
            </span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="sidebar-pin-button"
            onClick={togglePinned}
            aria-label={pinned ? 'إلغاء تثبيت القائمة' : 'تثبيت القائمة'}
            aria-pressed={pinned}
            title={pinned ? 'إلغاء تثبيت القائمة' : 'تثبيت القائمة'}
            data-testid="button-sidebar-pin"
          >
            {pinned ? <Pin size={17} aria-hidden="true" /> : <PinOff size={17} aria-hidden="true" />}
          </Button>
        </div>
        <Link
          href="/"
          className="sidebar-brand sidebar-brand-copy"
          onClick={onNavigate}
          aria-label="فريت مانجر — نظرة عامة"
          title="فريت مانجر"
        >
          <span>فريت مانجر<small>مركز العمليات</small></span>
        </Link>
      </div>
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
