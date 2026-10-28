import {
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import { MenuIcon } from 'lucide-react';
import { Button } from '../components/reui/ui/button';
import { Input } from '../components/ui/input';
import { ScrollArea } from '../components/ui/scroll-area';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '../components/ui/sheet';
import { ThemeControls } from './theme-controls';
import {
  ALL_ENTRIES,
  DESIGN_SYSTEM,
  NAV_GROUPS,
  OVERVIEW_ENTRY,
  type NavGroup,
} from './registry';
import './design-system-browser.css';

type SwipeOrigin = {
  x: number;
  y: number;
};

const DESKTOP_MEDIA_QUERY = '(min-width: 768px)';
const ANDROID_BACK_GESTURE_GUARD = 48;
const MAX_SWIPE_START_X = 156;
const SWIPE_TRIGGER_DISTANCE = 56;
const SWIPE_VERTICAL_TOLERANCE = 72;
type PreviewLanguage = 'en' | 'ar';

function readHashId(): string {
  const id = new URLSearchParams(window.location.hash.slice(1)).get('page');
  if (!id) {
    return OVERVIEW_ENTRY.id;
  }
  return ALL_ENTRIES.some((entry) => entry.id === id)
    ? id
    : OVERVIEW_ENTRY.id;
}

function useSelectedId(): [string, (id: string) => void] {
  const [selected, setSelected] = useState(readHashId);

  useEffect(() => {
    const onHashChange = () => setSelected(readHashId());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const select = (id: string) => {
    setSelected(id);
    window.location.hash = new URLSearchParams({ page: id }).toString();
  };

  return [selected, select];
}

function NavigationItems({
  showOverview,
  groups,
  activeId,
  query,
  select,
}: {
  showOverview: boolean;
  groups: NavGroup[];
  activeId: string;
  query: string;
  select: (id: string) => void;
}) {
  return (
    <nav aria-label="Design system navigation" className="space-y-5 py-2">
      {showOverview ? (
        <button
          type="button"
          onClick={() => select(OVERVIEW_ENTRY.id)}
          aria-current={OVERVIEW_ENTRY.id === activeId}
          className="block min-h-10 w-full rounded-md px-2 py-2 text-start text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[current=true]:bg-primary aria-[current=true]:text-primary-foreground"
        >
          {OVERVIEW_ENTRY.name}
        </button>
      ) : null}

      {groups.map((group) => (
        <div key={group.name}>
          <p className="px-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {group.name}
          </p>
          <div className="mt-2 space-y-1 border-s ps-2">
            {group.entries.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => select(entry.id)}
                aria-current={entry.id === activeId}
                className="block min-h-10 w-full rounded-md px-2 py-1.5 text-start text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[current=true]:bg-primary aria-[current=true]:text-primary-foreground"
              >
                {entry.name}
              </button>
            ))}
          </div>
        </div>
      ))}

      {!showOverview && groups.length === 0 ? (
        <p className="px-2 py-4 text-sm text-muted-foreground">
          No sections match “{query}”.
        </p>
      ) : null}
    </nav>
  );
}

function SidebarContents({
  idPrefix,
  active,
  groups,
  showOverview,
  query,
  setQuery,
  select,
  includeBrandHeader = false,
}: {
  idPrefix: string;
  active: (typeof ALL_ENTRIES)[number];
  groups: NavGroup[];
  showOverview: boolean;
  query: string;
  setQuery: (query: string) => void;
  select: (id: string) => void;
  includeBrandHeader?: boolean;
}) {
  return (
    <>
      {includeBrandHeader ? (
        <div className="shrink-0 border-b px-5 py-5">
          <p className="text-sm font-semibold">{DESIGN_SYSTEM.title}</p>
          <p className="mt-1 text-xs text-muted-foreground">Browse the system</p>
        </div>
      ) : null}

      <ThemeControls idPrefix={idPrefix} />

      <div className="shrink-0 p-4 pb-2">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search design system"
          placeholder="Search design system…"
        />
      </div>

      <ScrollArea className="min-h-0 flex-1 px-4 pb-4">
        <NavigationItems
          showOverview={showOverview}
          groups={groups}
          activeId={active.id}
          query={query}
          select={select}
        />
      </ScrollArea>
    </>
  );
}

export function DesignSystemBrowser() {
  const [selectedId, select] = useSelectedId();
  const [query, setQuery] = useState('');
  const [previewLanguage, setPreviewLanguage] =
    useState<PreviewLanguage>('en');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const appSwipeOrigin = useRef<SwipeOrigin | null>(null);
  const drawerSwipeOrigin = useRef<SwipeOrigin | null>(null);
  const mobileTrigger = useRef<HTMLButtonElement | null>(null);
  const mainScroll = useRef<HTMLElement>(null);
  const activeHeading = useRef<HTMLHeadingElement | null>(null);
  const pendingPageFocus = useRef<'desktop' | 'mobile' | null>(null);
  const mobilePanelId = 'askolo-design-system-mobile-navigation';
  const normalizedQuery = query.trim().toLowerCase();
  const isRtl = previewLanguage === 'ar';

  useLayoutEffect(() => {
    const root = document.documentElement;
    const previousLanguage = root.getAttribute('lang');
    const previousDirection = root.getAttribute('dir');

    root.setAttribute('lang', previewLanguage);
    root.setAttribute('dir', isRtl ? 'rtl' : 'ltr');

    return () => {
      if (previousLanguage === null) root.removeAttribute('lang');
      else root.setAttribute('lang', previousLanguage);
      if (previousDirection === null) root.removeAttribute('dir');
      else root.setAttribute('dir', previousDirection);
    };
  }, [isRtl, previewLanguage]);

  const filteredGroups = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        entries: group.name.toLowerCase().includes(normalizedQuery)
          ? group.entries
          : group.entries.filter((entry) =>
              `${entry.name} ${entry.description}`
                .toLowerCase()
                .includes(normalizedQuery),
            ),
      })).filter((group) => group.entries.length > 0),
    [normalizedQuery],
  );

  const active =
    ALL_ENTRIES.find((entry) => entry.id === selectedId) ?? OVERVIEW_ENTRY;
  const activeGroup = NAV_GROUPS.find((group) =>
    group.entries.some((entry) => entry.id === active.id),
  );
  const ActivePage = active.Page;

  useEffect(() => {
    mainScroll.current?.scrollTo({ top: 0 });
    if (pendingPageFocus.current === 'desktop') {
      pendingPageFocus.current = null;
      activeHeading.current?.focus();
    }
  }, [active.id]);

  useEffect(() => {
    const desktopViewport = window.matchMedia(DESKTOP_MEDIA_QUERY);
    const closeDrawerOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setMobileNavOpen(false);
    };

    desktopViewport.addEventListener('change', closeDrawerOnDesktop);
    return () =>
      desktopViewport.removeEventListener('change', closeDrawerOnDesktop);
  }, []);

  const showOverview = `${OVERVIEW_ENTRY.name} ${OVERVIEW_ENTRY.description}`
    .toLowerCase()
    .includes(normalizedQuery);

  const selectPage = (id: string) => {
    pendingPageFocus.current =
      id !== active.id ? (mobileNavOpen ? 'mobile' : 'desktop') : null;
    select(id);
    setMobileNavOpen(false);
  };

  const startEdgeSwipe = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (
      mobileNavOpen ||
      window.matchMedia(DESKTOP_MEDIA_QUERY).matches ||
      event.touches.length !== 1
    ) {
      appSwipeOrigin.current = null;
      return;
    }

    const touch = event.touches[0];
    const maxStartX = Math.min(MAX_SWIPE_START_X, window.innerWidth * 0.4);
    const startsInsideInlineStartLane =
      touch &&
      (isRtl
        ? touch.clientX <=
            window.innerWidth - ANDROID_BACK_GESTURE_GUARD &&
          touch.clientX >= window.innerWidth - maxStartX
        : touch.clientX >= ANDROID_BACK_GESTURE_GUARD &&
          touch.clientX <= maxStartX);
    appSwipeOrigin.current = startsInsideInlineStartLane
      ? { x: touch.clientX, y: touch.clientY }
      : null;
  };

  const openOnStartSwipe = (event: ReactTouchEvent<HTMLDivElement>) => {
    const origin = appSwipeOrigin.current;
    appSwipeOrigin.current = null;
    const touch = event.changedTouches[0];
    if (!origin || !touch) return;

    const deltaX = touch.clientX - origin.x;
    const deltaY = touch.clientY - origin.y;
    if (
      (isRtl
        ? deltaX <= -SWIPE_TRIGGER_DISTANCE
        : deltaX >= SWIPE_TRIGGER_DISTANCE) &&
      Math.abs(deltaY) <= SWIPE_VERTICAL_TOLERANCE &&
      Math.abs(deltaX) > Math.abs(deltaY)
    ) {
      setMobileNavOpen(true);
    }
  };

  const startDrawerSwipe = (event: ReactTouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    if (
      event.touches.length !== 1 ||
      window.matchMedia(DESKTOP_MEDIA_QUERY).matches ||
      !touch ||
      (isRtl
        ? touch.clientX > window.innerWidth - ANDROID_BACK_GESTURE_GUARD
        : touch.clientX < ANDROID_BACK_GESTURE_GUARD)
    ) {
      drawerSwipeOrigin.current = null;
      return;
    }

    drawerSwipeOrigin.current = { x: touch.clientX, y: touch.clientY };
  };

  const closeOnStartSwipe = (event: ReactTouchEvent<HTMLDivElement>) => {
    const origin = drawerSwipeOrigin.current;
    drawerSwipeOrigin.current = null;
    const touch = event.changedTouches[0];
    if (!origin || !touch) return;

    const deltaX = touch.clientX - origin.x;
    const deltaY = touch.clientY - origin.y;
    if (
      (isRtl
        ? deltaX >= SWIPE_TRIGGER_DISTANCE
        : deltaX <= -SWIPE_TRIGGER_DISTANCE) &&
      Math.abs(deltaY) <= SWIPE_VERTICAL_TOLERANCE &&
      Math.abs(deltaX) > Math.abs(deltaY)
    ) {
      setMobileNavOpen(false);
    }
  };

  const clearAppSwipe = () => {
    appSwipeOrigin.current = null;
  };
  const clearDrawerSwipe = () => {
    drawerSwipeOrigin.current = null;
  };

  return (
    <div
      className="askolo-design-system-shell mobile-swipe-surface relative isolate grid h-dvh min-h-0 grid-cols-1 grid-rows-1 overflow-hidden bg-background text-foreground md:grid-cols-[260px_minmax(0,1fr)]"
      onTouchStart={startEdgeSwipe}
      onTouchEnd={openOnStartSwipe}
      onTouchCancel={clearAppSwipe}
    >
      <a
        href="#main-content"
        className="absolute start-4 top-3 z-50 -translate-y-16 rounded-md bg-primary px-4 py-2 text-primary-foreground shadow-lg transition-transform focus-visible:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none"
        onClick={(event) => {
          event.preventDefault();
          mainScroll.current?.scrollTo({ top: 0 });
          mainScroll.current?.focus();
        }}
      >
        Skip to main content
      </a>

      <aside className="askolo-glass-sidebar relative z-10 hidden min-h-0 flex-col overflow-hidden border-e shadow-lg md:flex md:rounded-e-xl">
        <SidebarContents
          idPrefix="desktop"
          active={active}
          groups={filteredGroups}
          showOverview={showOverview}
          query={query}
          setQuery={setQuery}
          select={selectPage}
          includeBrandHeader
        />
      </aside>

      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent
          id={mobilePanelId}
          side={isRtl ? 'right' : 'left'}
          className="askolo-glass-sidebar mobile-sidebar-sheet mobile-swipe-surface flex w-[min(86vw,320px)] flex-col overflow-hidden rounded-e-xl bg-transparent p-0 md:hidden"
          onTouchStart={startDrawerSwipe}
          onTouchEnd={closeOnStartSwipe}
          onTouchCancel={clearDrawerSwipe}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const focusPageHeading =
              pendingPageFocus.current === 'mobile';
            pendingPageFocus.current = null;
            requestAnimationFrame(() => {
              if (focusPageHeading && activeHeading.current?.isConnected) {
                activeHeading.current.focus();
              } else if (mobileTrigger.current?.isConnected) {
                mobileTrigger.current.focus();
              } else {
                mainScroll.current?.focus();
              }
            });
          }}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Askolo Design System navigation</SheetTitle>
            <SheetDescription>
              Choose a section, or swipe {isRtl ? 'right' : 'left'} from inside
              the sidebar to close it.
            </SheetDescription>
          </SheetHeader>
          <SidebarContents
            idPrefix="mobile"
            active={active}
            groups={filteredGroups}
            showOverview={showOverview}
            query={query}
            setQuery={setQuery}
            select={selectPage}
            includeBrandHeader
          />
        </SheetContent>
      </Sheet>

      <main
        ref={mainScroll}
        id="main-content"
        tabIndex={-1}
        className="relative z-10 min-h-0 min-w-0 overflow-y-auto px-4 py-5 sm:px-10 sm:py-10 lg:px-14"
      >
        <Button
          ref={mobileTrigger}
          type="button"
          variant="outline"
          size="lg"
          aria-haspopup="dialog"
          aria-expanded={mobileNavOpen}
          aria-controls={mobilePanelId}
          className="mb-3 min-h-11 w-full justify-start gap-3 md:hidden"
          onClick={() => setMobileNavOpen(true)}
        >
          <MenuIcon aria-hidden="true" className="size-4" />
          Browse sections
          <span className="ms-auto text-muted-foreground">{active.name}</span>
        </Button>
        <p className="mb-6 text-xs text-muted-foreground md:hidden">
          Swipe {isRtl ? 'left' : 'right'} just inside the{' '}
          {isRtl ? 'right' : 'left'} edge to open navigation.
        </p>
        <div className="mx-auto max-w-5xl">
          <header className="border-b pb-8">
            {active.id === OVERVIEW_ENTRY.id ? (
              <>
                <h1
                  ref={activeHeading}
                  tabIndex={-1}
                  className="text-3xl font-bold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 sm:text-4xl"
                >
                  {DESIGN_SYSTEM.title}
                </h1>
                <p className="mt-3 max-w-2xl text-muted-foreground">
                  {DESIGN_SYSTEM.description}
                </p>
              </>
            ) : (
              <>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {activeGroup?.name}
                </p>
                <h1
                  ref={activeHeading}
                  tabIndex={-1}
                  className="mt-2 text-2xl font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4"
                >
                  {active.name}
                </h1>
                <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                  {active.description}
                </p>
              </>
            )}
          </header>

          <div className="flex flex-col gap-2 border-b py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p
                id="preview-direction-label"
                className="text-sm font-medium"
              >
                Preview language and direction
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Direction testing only; the style-guide copy is not translated.
              </p>
            </div>
            <div
              role="group"
              aria-labelledby="preview-direction-label"
              className="flex flex-wrap gap-2"
            >
              <Button
                type="button"
                size="sm"
                variant={previewLanguage === 'en' ? 'secondary' : 'outline'}
                aria-pressed={previewLanguage === 'en'}
                onClick={() => setPreviewLanguage('en')}
              >
                <span lang="en" dir="ltr">
                  English · LTR
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant={previewLanguage === 'ar' ? 'secondary' : 'outline'}
                aria-pressed={previewLanguage === 'ar'}
                onClick={() => setPreviewLanguage('ar')}
              >
                <span lang="ar" dir="rtl">
                  العربية · RTL
                </span>
              </Button>
            </div>
          </div>

          <div className="preview-surface pt-8">
            <Suspense
              fallback={
                <div
                  role="status"
                  className="rounded-xl border bg-card p-6 text-sm text-muted-foreground"
                >
                  Loading preview…
                </div>
              }
            >
              <ActivePage />
            </Suspense>
          </div>
        </div>
      </main>
    </div>
  );
}
