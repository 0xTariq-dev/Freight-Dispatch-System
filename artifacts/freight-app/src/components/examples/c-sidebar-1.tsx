import { useState, type FocusEvent } from 'react';
import { Link } from 'wouter';
import type { AuthUser } from '@workspace/api-client-react';
import type { LucideIcon } from 'lucide-react';
import { LogOut, Truck, UserRound } from 'lucide-react';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@workspace/askolo-design-system/components/reui/ui/avatar';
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
  user: AuthUser | null;
  logout: () => void;
  onNavigate: () => void;
  onTogglePinned: () => void;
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
}: C1SidebarProps) {
  const [pointerHovered, setPointerHovered] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [collapseUntilPointerExit, setCollapseUntilPointerExit] = useState(false);
  const expanded = pinned || mobileOpen || (!collapseUntilPointerExit && (pointerHovered || focusWithin));
  const showSidebarToggleIcon = pointerHovered;
  const displayName = [user?.firstName, user?.lastName]
    .filter((part): part is string => Boolean(part?.trim()))
    .join(' ')
    .trim() || 'حساب المستخدم';
  const profileImageUrl = getSafeProfileImageUrl(user?.profileImageUrl);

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
      onMouseEnter={onPointerEnter}
      onMouseLeave={onPointerLeave}
      onFocusCapture={() => {
        setFocusWithin(true);
        setCollapseUntilPointerExit(false);
      }}
      onBlurCapture={onBlur}
      aria-label="التنقل الرئيسي"
    >
      <div className="sidebar-brand-row">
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
          <span
            className={`sidebar-toggle-glyph ${showSidebarToggleIcon ? 'is-panel' : ''}`}
            aria-hidden="true"
          >
            <span className="sidebar-toggle-brand">
              <span className={`brand-symbol ${pinned ? 'brand-symbol-pinned' : ''}`}>
                <Truck className="brand-toggle-icon" size={20} aria-hidden="true" />
              </span>
            </span>
            <span className="sidebar-toggle-panel">
              <SidebarFilledIcon />
            </span>
          </span>
        </Button>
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
          <span className="sidebar-profile-copy" aria-hidden="true">
            {displayName}
          </span>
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

function getSafeProfileImageUrl(value: string | null | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function SidebarFilledIcon() {
  return (
    <svg
      className="brand-toggle-icon"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 5h3v14H5z" fill="currentColor" opacity=".45" stroke="none" />
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M9 3v18" />
    </svg>
  );
}
