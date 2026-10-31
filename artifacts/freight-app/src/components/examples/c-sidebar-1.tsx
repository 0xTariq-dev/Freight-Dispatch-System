import { useEffect, useRef, useState, type FocusEvent, type TouchEvent } from 'react';
import { Link } from 'wouter';
import type { AuthUser } from '@workspace/api-client-react';
import type { LucideIcon } from 'lucide-react';
import { LogOut, UserRound } from 'lucide-react';
import { CompanyLogo } from '@/components/CompanyLogo';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@workspace/askolo-design-system/components/reui/ui/avatar';
import { Button } from '@workspace/askolo-design-system/components/reui/ui/button';
import { translateText, useLanguage } from '@/i18n';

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
  user: AuthUser | null;
  logout: () => void;
  onNavigate: () => void;
  onTogglePinned: () => void;
  direction: 'rtl' | 'ltr';
};

export function C1Sidebar({
  routes,
  current,
  mobileOpen,
  pinned,
  user,
  logout,
  onNavigate,
  onTogglePinned,
  direction,
}: C1SidebarProps) {
  const { locale } = useLanguage();
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches
  );
  const [pointerHovered, setPointerHovered] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [collapseUntilPointerExit, setCollapseUntilPointerExit] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const expanded = pinned || mobileOpen || (!collapseUntilPointerExit && (pointerHovered || focusWithin));
  const showSidebarToggleIcon = pointerHovered;
  const fillSidebarToggleIcon = pointerHovered && expanded;
  const displayName = [user?.firstName, user?.lastName]
    .filter((part): part is string => Boolean(part?.trim()))
    .join(' ')
    .trim() || translateText('حساب المستخدم', locale);
  const profileImageUrl = getSafeProfileImageUrl(user?.profileImageUrl);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 760px)');
    const update = () => setIsMobileViewport(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!mobileOpen) {
      setPointerHovered(false);
      setFocusWithin(false);
      setCollapseUntilPointerExit(false);
      touchStart.current = null;
    }
  }, [mobileOpen]);

  function closeSidebar() {
    setPointerHovered(false);
    setFocusWithin(false);
    setCollapseUntilPointerExit(false);
    touchStart.current = null;
    onNavigate();
  }

  function handleBrandToggle() {
    if (isMobileViewport) {
      closeSidebar();
      return;
    }
    togglePinned();
  }

  function onTouchStart(event: TouchEvent<HTMLElement>) {
    if (!mobileOpen || !event.touches[0]) return;
    touchStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }

  function onTouchEnd(event: TouchEvent<HTMLElement>) {
    const start = touchStart.current;
    const end = event.changedTouches[0];
    touchStart.current = null;
    if (!mobileOpen || !start || !end) return;
    const deltaX = end.clientX - start.x;
    const deltaY = end.clientY - start.y;
    const swipedOut = direction === 'rtl' ? deltaX > 70 : deltaX < -70;
    if (swipedOut && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) closeSidebar();
  }

  function onPointerEnter() {
    if (window.matchMedia('(min-width: 761px)').matches) {
      setPointerHovered(true);
      setCollapseUntilPointerExit(false);
    }
  }

  function onPointerLeave() {
    setPointerHovered(false);
    setFocusWithin(false);
    setCollapseUntilPointerExit(false);
  }

  function togglePinned() {
    if (pinned) {
      setCollapseUntilPointerExit(true);
      setFocusWithin(false);
    } else {
      setCollapseUntilPointerExit(false);
    }
    onTogglePinned();
  }

  function onBlur(event: FocusEvent<HTMLElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setFocusWithin(false);
    }
  }

  return (
    <aside
      className={`sidebar ${expanded ? 'sidebar-expanded' : 'sidebar-collapsed'} ${mobileOpen ? 'sidebar-open' : ''}`}
      dir={direction}
      onMouseEnter={onPointerEnter}
      onMouseLeave={onPointerLeave}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onFocusCapture={() => {
        setFocusWithin(true);
        setCollapseUntilPointerExit(false);
      }}
      onBlurCapture={onBlur}
      aria-label={translateText('التنقل الرئيسي', locale)}
    >
      <div className="sidebar-brand-row">
        <Button
          type="button"
          variant="ghost"
          className="sidebar-brand-toggle"
          onClick={handleBrandToggle}
          aria-label={translateText(mobileOpen ? 'إغلاق القائمة الجانبية' : pinned ? 'طي القائمة الجانبية' : 'تثبيت القائمة الجانبية', locale)}
          aria-expanded={isMobileViewport ? mobileOpen : expanded}
          aria-pressed={isMobileViewport ? mobileOpen : pinned}
          title={translateText(mobileOpen ? 'إغلاق القائمة الجانبية' : pinned ? 'طي القائمة الجانبية' : 'تثبيت القائمة الجانبية', locale)}
          data-testid="button-sidebar-toggle"
        >
          <span
            className={`sidebar-toggle-glyph ${showSidebarToggleIcon ? 'is-panel' : ''} ${fillSidebarToggleIcon ? 'is-filled' : ''}`}
            aria-hidden="true"
          >
            <span className="sidebar-toggle-brand">
              <span className={`brand-symbol ${pinned ? 'brand-symbol-pinned' : ''}`}>
                <CompanyLogo resolution={96} className="brand-toggle-icon company-logo-image" />
              </span>
            </span>
            <span className="sidebar-toggle-panel">
              <SidebarToggleIcon />
            </span>
          </span>
        </Button>
        <Link
          href="/"
          className="sidebar-brand sidebar-brand-copy"
          onClick={closeSidebar}
          aria-label={translateText('Global Express — نظرة عامة', locale)}
          title="Global Express"
        >
          <span>Global Express<small>{translateText('مركز العمليات', locale)}</small></span>
        </Link>
      </div>
      <div className="side-nav-top-space" aria-hidden="true" />
      <nav id="primary-navigation" className="side-nav">
        {routes.map(({ key, path, label, icon: Icon }) => (
          <Link
            key={key}
            href={path}
            onClick={closeSidebar}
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
        <div className="sidebar-profile" title={displayName}>
          <Avatar
            className="sidebar-profile-avatar"
            role="img"
            aria-label={displayName}
          >
            {profileImageUrl && (
              <AvatarImage
                src={profileImageUrl}
                alt=""
                referrerPolicy="no-referrer"
              />
            )}
            <AvatarFallback aria-hidden="true">
              {displayName.slice(0, 1) || <UserRound size={16} />}
            </AvatarFallback>
          </Avatar>
          <span className="sidebar-profile-copy" aria-hidden="true" dir="auto">
            {displayName}
          </span>
        </div>
        <Button
          type="button"
          variant="ghost"
          className="side-link logout-link"
          onClick={logout}
          aria-label={!expanded ? translateText('تسجيل الخروج', locale) : undefined}
          title={!expanded ? translateText('تسجيل الخروج', locale) : undefined}
          data-testid="button-logout"
        >
          <LogOut size={18} aria-hidden="true" />
          <span className="side-link-copy">{translateText('تسجيل الخروج', locale)}</span>
        </Button>
      </div>
    </aside>
  );
}

function getSafeProfileImageUrl(value: string | null | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function SidebarToggleIcon() {
  return (
    <span className="sidebar-toggle-icon-stack" aria-hidden="true">
      <svg
        className="sidebar-toggle-outline"
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path d="M19.25 4H4.75A2.755 2.755 0 0 0 2 6.75v10.5A2.755 2.755 0 0 0 4.75 20h14.5A2.755 2.755 0 0 0 22 17.25V6.75A2.755 2.755 0 0 0 19.25 4M3.5 17.25V6.75c0-.69.56-1.25 1.25-1.25H8.5v13H4.75c-.69 0-1.25-.56-1.25-1.25m17 0c0 .69-.56 1.25-1.25 1.25H10v-13h9.25c.69 0 1.25.56 1.25 1.25z" />
      </svg>
      <span className="sidebar-toggle-fill-clip">
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M19.25 4H4.75A2.755 2.755 0 0 0 2 6.75v10.5A2.755 2.755 0 0 0 4.75 20h14.5A2.755 2.755 0 0 0 22 17.25V6.75A2.755 2.755 0 0 0 19.25 4m1.25 13.25c0 .69-.56 1.25-1.25 1.25H9v-13h10.25c.69 0 1.25.56 1.25 1.25z" />
        </svg>
      </span>
    </span>
  );
}
