import {
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  defaultDropAnimation,
  DndContext,
  DragOverlay,
  MeasuringStrategy,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type DragCancelEvent,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  rectSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { Button } from '../../components/reui/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/reui/ui/card';
import './layout-swap.css';

const DASHBOARD_SLOTS = [
  { id: 'top-left', label: 'top left' },
  { id: 'top-center', label: 'top center' },
  { id: 'top-right', label: 'top right' },
  { id: 'bottom-left', label: 'bottom left' },
  { id: 'bottom-center', label: 'bottom center' },
  { id: 'bottom-right', label: 'bottom right' },
] as const;

type SlotId = (typeof DASHBOARD_SLOTS)[number]['id'];
type CardId = 'today' | 'tasks' | 'activity' | 'spaces' | 'upcoming' | 'goals';
type CardSize = { columns: number; rows: number };
type ResizeBoundary = 'width-min' | 'width-max' | 'height-min' | 'height-max';
type ResizeLimits = {
  minColumns: number;
  maxColumns: number;
  minRows: number;
  maxRows: number;
};
type GridMetrics = {
  columns: number;
  width: number;
  columnGap: number;
  rowSize: number;
  rowGap: number;
};
type ResizeSession =
  | {
      cardId: CardId;
      mode: 'keyboard';
      startSize: CardSize;
      currentSize: CardSize;
    }
  | {
      cardId: CardId;
      mode: 'pointer';
      pointerId: number;
      startX: number;
      startY: number;
      startWidth: number;
      startHeight: number;
      startSize: CardSize;
      currentSize: CardSize;
      metrics: GridMetrics;
      boundary: ResizeBoundary | null;
    };

const CARD_SIZE_LIMITS: Record<CardId, ResizeLimits> = {
  today: { minColumns: 4, maxColumns: 12, minRows: 8, maxRows: 16 },
  tasks: { minColumns: 4, maxColumns: 12, minRows: 8, maxRows: 16 },
  activity: { minColumns: 4, maxColumns: 8, minRows: 8, maxRows: 12 },
  spaces: { minColumns: 4, maxColumns: 8, minRows: 8, maxRows: 12 },
  upcoming: { minColumns: 4, maxColumns: 8, minRows: 8, maxRows: 16 },
  goals: { minColumns: 4, maxColumns: 12, minRows: 8, maxRows: 16 },
};

const DEFAULT_CARD_SIZES: Record<CardId, CardSize> = {
  today: { columns: 4, rows: 12 },
  tasks: { columns: 4, rows: 12 },
  activity: { columns: 4, rows: 12 },
  spaces: { columns: 4, rows: 12 },
  upcoming: { columns: 4, rows: 12 },
  goals: { columns: 4, rows: 12 },
};

const VARIED_CARD_SIZES: Record<CardId, CardSize> = {
  today: { columns: 4, rows: 8 },
  tasks: { columns: 4, rows: 12 },
  activity: { columns: 8, rows: 12 },
  spaces: { columns: 4, rows: 8 },
  upcoming: { columns: 6, rows: 12 },
  goals: { columns: 12, rows: 16 },
};

type DashboardCard = {
  id: CardId;
  title: string;
  description: string;
};

const DASHBOARD_CARDS: Record<CardId, DashboardCard> = {
  today: {
    id: 'today',
    title: 'Today',
    description: 'A quick view of the day ahead.',
  },
  tasks: {
    id: 'tasks',
    title: 'Tasks',
    description: 'Small steps, all in one place.',
  },
  activity: {
    id: 'activity',
    title: 'Recent activity',
    description: 'Updates from your spaces.',
  },
  spaces: {
    id: 'spaces',
    title: 'Shared spaces',
    description: 'Your spaces at a glance.',
  },
  upcoming: {
    id: 'upcoming',
    title: 'Coming up',
    description: 'A few things on the horizon.',
  },
  goals: {
    id: 'goals',
    title: 'Weekly goals',
    description: 'Progress on this week’s plans.',
  },
};

function clampCardSize(cardId: CardId, size: CardSize): CardSize {
  const limits = CARD_SIZE_LIMITS[cardId];
  return {
    columns: Math.max(
      limits.minColumns,
      Math.min(limits.maxColumns, size.columns),
    ),
    rows: Math.max(limits.minRows, Math.min(limits.maxRows, size.rows)),
  };
}

function getGridSpan(sizeColumns: number, gridColumns: number) {
  if (gridColumns === 12) {
    return sizeColumns;
  }

  if (gridColumns === 24) {
    return sizeColumns * 2;
  }

  return 1;
}

function getGridMetrics(element: HTMLElement): GridMetrics | undefined {
  const grid = element.closest<HTMLElement>('[data-testid="dashboard-grid"]');
  if (!grid) return undefined;

  const computedStyle = window.getComputedStyle(grid);
  return {
    columns: window.innerWidth >= 1280 ? 24 : window.innerWidth >= 768 ? 12 : 1,
    width: grid.getBoundingClientRect().width,
    columnGap: Number.parseFloat(computedStyle.columnGap) || 0,
    rowSize: Number.parseFloat(computedStyle.gridAutoRows) || 0,
    rowGap: Number.parseFloat(computedStyle.rowGap) || 0,
  };
}

function getGridCardWidth(sizeColumns: number, metrics: GridMetrics) {
  if (metrics.columns === 1) return metrics.width;

  const span = getGridSpan(sizeColumns, metrics.columns);
  const trackWidth =
    (metrics.width - (metrics.columns - 1) * metrics.columnGap) /
    metrics.columns;
  return span * trackWidth + (span - 1) * metrics.columnGap;
}

function getGridCardHeight(rows: number, metrics: GridMetrics) {
  return rows * metrics.rowSize + (rows - 1) * metrics.rowGap;
}

function getNearestValue(
  target: number,
  minimum: number,
  maximum: number,
  measure: (value: number) => number,
) {
  let nearestValue = minimum;
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (let value = minimum; value <= maximum; value += 1) {
    const distance = Math.abs(measure(value) - target);
    if (distance < nearestDistance) {
      nearestValue = value;
      nearestDistance = distance;
    }
  }

  return nearestValue;
}

function resizeToPointer(
  cardId: CardId,
  session: Extract<ResizeSession, { mode: 'pointer' }>,
  clientX: number,
  clientY: number,
): { size: CardSize; boundary: ResizeBoundary | null } {
  const limits = CARD_SIZE_LIMITS[cardId];
  const requestedWidth = session.startWidth + clientX - session.startX;
  const requestedHeight = session.startHeight + clientY - session.startY;
  let boundary: ResizeBoundary | null = null;

  if (session.metrics.columns > 1) {
    if (
      requestedWidth >
      getGridCardWidth(limits.maxColumns, session.metrics) + 2
    ) {
      boundary = 'width-max';
    } else if (
      requestedWidth <
      getGridCardWidth(limits.minColumns, session.metrics) - 2
    ) {
      boundary = 'width-min';
    }
  }

  if (
    requestedHeight > getGridCardHeight(limits.maxRows, session.metrics) + 2
  ) {
    boundary ??= 'height-max';
  } else if (
    requestedHeight < getGridCardHeight(limits.minRows, session.metrics) - 2
  ) {
    boundary ??= 'height-min';
  }

  const columns =
    session.metrics.columns === 1
      ? session.startSize.columns
      : getNearestValue(
          requestedWidth,
          limits.minColumns,
          limits.maxColumns,
          (value) => getGridCardWidth(value, session.metrics),
        );
  const rows = getNearestValue(
    requestedHeight,
    limits.minRows,
    limits.maxRows,
    (value) => getGridCardHeight(value, session.metrics),
  );

  return {
    size: clampCardSize(cardId, { columns, rows }),
    boundary,
  };
}

function getResizeBoundaryMessage(cardId: CardId, boundary: ResizeBoundary) {
  const direction = boundary.endsWith('min') ? 'minimum' : 'maximum';
  const dimension = boundary.startsWith('width') ? 'width' : 'height';
  return `${DASHBOARD_CARDS[cardId].title} is at its ${direction} ${dimension}.`;
}

function playResizeBoundaryFeedback(
  handle: HTMLButtonElement,
  cardId: CardId,
  boundary: ResizeBoundary,
) {
  const card = handle.closest<HTMLElement>(
    `[data-testid="dashboard-card-${cardId}"]`,
  );
  if (!card) return;

  const feedbackId = (Number(card.dataset.resizeBoundaryId) || 0) + 1;
  card.dataset.resizeBoundary = boundary;
  card.dataset.resizeBoundaryId = String(feedbackId);

  const clearFeedback = () => {
    if (card.dataset.resizeBoundaryId !== String(feedbackId)) return;
    delete card.dataset.resizeBoundary;
    delete card.dataset.resizeBoundaryId;
  };

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.setTimeout(clearFeedback, 350);
    return;
  }

  card.getAnimations().forEach((animation) => animation.cancel());
  const animation = card.animate(
    [
      { transform: 'scale(1)' },
      { transform: 'scale(1.025)' },
      { transform: 'scale(0.99)' },
      { transform: 'scale(1)' },
    ],
    { duration: 280, easing: 'ease-out' },
  );
  void animation.finished.then(clearFeedback, clearFeedback);
}

function describeCardSize(size: CardSize) {
  return `${size.columns} width step${size.columns === 1 ? '' : 's'} by ${size.rows} height step${size.rows === 1 ? '' : 's'}`;
}

const INITIAL_ASSIGNMENTS: Record<SlotId, CardId> = {
  'top-left': 'today',
  'top-center': 'tasks',
  'top-right': 'activity',
  'bottom-left': 'spaces',
  'bottom-center': 'upcoming',
  'bottom-right': 'goals',
};

function DashboardCardContent({
  card,
  reviewed,
  onToggleReviewed,
  isPreview = false,
}: {
  card: DashboardCard;
  reviewed: boolean;
  onToggleReviewed: () => void;
  isPreview?: boolean;
}) {
  switch (card.id) {
    case 'today':
      return (
        <div className="space-y-3">
          <p className="text-2xl font-semibold">3 plans</p>
          <p className="text-sm text-muted-foreground">
            Next · Focus time at 10:00
          </p>
        </div>
      );
    case 'tasks':
      return (
        <div className="space-y-2 text-sm">
          <p>Finalize the weekly plan</p>
          <p className="text-muted-foreground">Pick up groceries</p>
          <p className="text-muted-foreground">Review the shared budget</p>
        </div>
      );
    case 'activity':
      return (
        <div className="space-y-3">
          <p className="text-sm">Mina added a note to Family.</p>
          <p className="text-xs text-muted-foreground">2 hours ago</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isPreview}
            tabIndex={isPreview ? -1 : undefined}
            onClick={onToggleReviewed}
            aria-pressed={reviewed}
          >
            {reviewed ? 'Reviewed' : 'Mark reviewed'}
          </Button>
        </div>
      );
    case 'spaces':
      return (
        <div className="space-y-2 text-sm">
          <p>Personal <span className="text-muted-foreground">· You</span></p>
          <p>Family <span className="text-muted-foreground">· 3 members</span></p>
          <p>Work <span className="text-muted-foreground">· 5 members</span></p>
        </div>
      );
    case 'upcoming':
      return (
        <div className="space-y-2 text-sm">
          <p>Tomorrow · Project check-in</p>
          <p className="text-muted-foreground">Friday · Family dinner</p>
          <p className="text-xs text-muted-foreground">2 events this week</p>
        </div>
      );
    case 'goals':
      return (
        <div className="space-y-3">
          <p className="text-2xl font-semibold">4 of 6</p>
          <div
            className="h-2 overflow-hidden rounded-full bg-muted"
            role="meter"
            aria-label="Weekly goal progress"
            aria-valuemin={0}
            aria-valuemax={6}
            aria-valuenow={4}
          >
            <div className="h-full w-2/3 rounded-full bg-primary" />
          </div>
          <p className="text-sm text-muted-foreground">Two plans left this week</p>
        </div>
      );
  }
}

function DashboardCardDragPreview({
  card,
  reviewed,
}: {
  card: DashboardCard;
  reviewed: boolean;
}) {
  return (
    <div
      data-testid="dashboard-drag-overlay"
      className="h-full w-full"
      aria-hidden="true"
    >
      <Card className="relative h-full w-full">
        <CardHeader className="pl-12">
          <CardTitle className="col-span-full">{card.title}</CardTitle>
          <CardDescription className="col-span-full">
            {card.description}
          </CardDescription>
          <CardAction className="absolute left-0 top-0 z-10">
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground">
              <GripVertical className="size-4" aria-hidden="true" />
            </span>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-3">
          <DashboardCardContent
            card={card}
            reviewed={reviewed}
            onToggleReviewed={() => {}}
            isPreview
          />
        </CardContent>
      </Card>
    </div>
  );
}

function SortableDashboardCard({
  card,
  slot,
  slotNumber,
  size,
  reviewed,
  onToggleReviewed,
  isKeyboardActive,
  isKeyboardTarget,
  isResizing,
  targetSlotNumber,
  onKeyboardKeyDown,
  onResizeHandleClick,
  onResizePointerDown,
  onResizePointerMove,
  onResizePointerUp,
  onResizePointerCancel,
  onResizeKeyDown,
}: {
  card: DashboardCard;
  slot: (typeof DASHBOARD_SLOTS)[number];
  slotNumber: number;
  size: CardSize;
  reviewed: boolean;
  onToggleReviewed: () => void;
  isKeyboardActive: boolean;
  isKeyboardTarget: boolean;
  isResizing: boolean;
  targetSlotNumber?: number;
  onKeyboardKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onResizeHandleClick: () => void;
  onResizePointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onResizePointerMove: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onResizePointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onResizePointerCancel: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onResizeKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: card.id, disabled: isResizing });

  function handleResizeClick(event: ReactMouseEvent<HTMLButtonElement>) {
    if (event.detail !== 0) return;
    onResizeHandleClick();
  }

  return (
    <div
      ref={setNodeRef}
      data-testid={`dashboard-slot-${slot.id}`}
      data-slot-id={slot.id}
      data-card-id={card.id}
      data-card-width={size.columns}
      data-card-height={size.rows}
      role="listitem"
      aria-label={`${card.title}, dashboard slot ${slotNumber}`}
      className={`dashboard-resize-item ${
        isDragging || isResizing ? 'opacity-50' : ''
      } ${isKeyboardTarget ? 'rounded-xl ring-2 ring-ring ring-offset-2' : ''}`}
      style={{
        '--tablet-span': getGridSpan(size.columns, 12),
        '--desktop-span': getGridSpan(size.columns, 24),
        '--row-span': size.rows,
        '--dashboard-sort-transition': transition ?? 'none',
        transform: CSS.Transform.toString(transform),
      } as CSSProperties}
    >
      <Card
        data-testid={`dashboard-card-${card.id}`}
        className="relative h-full"
      >
        <CardHeader className="pl-12">
          <CardTitle className="col-span-full">{card.title}</CardTitle>
          <CardDescription className="col-span-full">
            {card.description}
          </CardDescription>
          <CardAction className="absolute left-0 top-0 z-10">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="text-muted-foreground touch-none cursor-grab active:cursor-grabbing"
              aria-label={
                isKeyboardActive
                  ? `Move ${card.title}, target slot ${targetSlotNumber}`
                  : `Move ${card.title}`
              }
              data-testid={`drag-handle-${card.id}`}
              {...attributes}
              {...listeners}
              aria-pressed={isKeyboardActive}
              onKeyDown={onKeyboardKeyDown}
            >
              <GripVertical className="size-4" aria-hidden="true" />
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-3 pb-8">
          <DashboardCardContent
            card={card}
            reviewed={reviewed}
            onToggleReviewed={onToggleReviewed}
          />
        </CardContent>
        <button
          type="button"
          className="absolute bottom-0 right-0 z-10 inline-flex size-8 shrink-0 items-end justify-end rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:text-foreground group-hover/card:text-foreground active:translate-y-px touch-none cursor-nwse-resize"
          aria-label={
            isResizing
              ? `Finish resizing ${card.title}`
              : `Resize ${card.title}`
          }
          aria-describedby="dashboard-resize-help"
          aria-pressed={isResizing}
          data-testid={`resize-handle-${card.id}`}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.stopPropagation();
            event.currentTarget.setPointerCapture(event.pointerId);
            onResizePointerDown(event);
          }}
          onPointerMove={onResizePointerMove}
          onPointerUp={onResizePointerUp}
          onPointerCancel={onResizePointerCancel}
          onKeyDown={onResizeKeyDown}
          onClick={handleResizeClick}
        >
          <svg
            viewBox="0 0 16 16"
            className="size-4"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M5 13 13 5M9 13l4-4M13 13v-1"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.5"
            />
          </svg>
        </button>
      </Card>
    </div>
  );
}

function getCardId(id: string): CardId | undefined {
  return Object.hasOwn(DASHBOARD_CARDS, id) ? (id as CardId) : undefined;
}

function swapSlots(
  assignments: Record<SlotId, CardId>,
  firstSlot: SlotId,
  secondSlot: SlotId,
): Record<SlotId, CardId> {
  return {
    ...assignments,
    [firstSlot]: assignments[secondSlot],
    [secondSlot]: assignments[firstSlot],
  };
}

export function LayoutSwapDemo() {
  const [assignments, setAssignments] = useState(INITIAL_ASSIGNMENTS);
  const [reviewed, setReviewed] = useState(false);
  const [cardSizes, setCardSizes] = useState(DEFAULT_CARD_SIZES);
  const [variedCardSizes, setVariedCardSizes] = useState(false);
  const [activeCardId, setActiveCardId] = useState<CardId | null>(null);
  const [activeResize, setActiveResize] = useState<ResizeSession | null>(null);
  const [keyboardMove, setKeyboardMove] = useState<{
    cardId: CardId;
    targetSlot: SlotId;
  } | null>(null);
  const [announcement, setAnnouncement] = useState(
    'Drag a card handle to another slot to swap the cards.',
  );
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 5 },
    }),
  );

  function handleResizePointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    cardId: CardId,
  ) {
    const metrics = getGridMetrics(event.currentTarget);
    const item = event.currentTarget.closest<HTMLElement>(
      '.dashboard-resize-item',
    );
    if (!metrics || !item) return;

    const rect = item.getBoundingClientRect();
    const size = cardSizes[cardId];
    setActiveResize({
      cardId,
      mode: 'pointer',
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startWidth: rect.width,
      startHeight: rect.height,
      startSize: size,
      currentSize: size,
      metrics,
      boundary: null,
    });
    setAnnouncement(
      `Resizing ${DASHBOARD_CARDS[cardId].title}. Drag right or down to change size; release to keep it or press Escape to cancel.`,
    );
  }

  function handleResizePointerMove(
    event: ReactPointerEvent<HTMLButtonElement>,
    cardId: CardId,
  ) {
    if (
      activeResize?.mode !== 'pointer' ||
      activeResize.cardId !== cardId ||
      activeResize.pointerId !== event.pointerId
    ) {
      return;
    }

    const { size: nextSize, boundary } = resizeToPointer(
      cardId,
      activeResize,
      event.clientX,
      event.clientY,
    );
    const changed =
      nextSize.columns !== activeResize.currentSize.columns ||
      nextSize.rows !== activeResize.currentSize.rows;

    if (changed) {
      setCardSizes((current) => ({ ...current, [cardId]: nextSize }));
      setVariedCardSizes(false);
      setAnnouncement(
        `${DASHBOARD_CARDS[cardId].title}: ${describeCardSize(nextSize)}.`,
      );
    }

    if (boundary && activeResize.boundary !== boundary) {
      playResizeBoundaryFeedback(event.currentTarget, cardId, boundary);
      setAnnouncement(getResizeBoundaryMessage(cardId, boundary));
    }

    setActiveResize({
      ...activeResize,
      currentSize: nextSize,
      boundary,
    });
  }

  function finishPointerResize(
    event: ReactPointerEvent<HTMLButtonElement>,
    cardId: CardId,
    cancelled = false,
  ) {
    if (
      activeResize?.mode !== 'pointer' ||
      activeResize.cardId !== cardId ||
      activeResize.pointerId !== event.pointerId
    ) {
      return;
    }

    if (cancelled) {
      setCardSizes((current) => ({
        ...current,
        [cardId]: activeResize.startSize,
      }));
      setAnnouncement(
        `${DASHBOARD_CARDS[cardId].title} resize cancelled. Its previous size was restored.`,
      );
    } else {
      setAnnouncement(
        `${DASHBOARD_CARDS[cardId].title} resized to ${describeCardSize(activeResize.currentSize)}.`,
      );
    }
    setActiveResize(null);
  }

  function handleResizeHandleClick(cardId: CardId) {
    if (activeResize?.cardId === cardId) {
      setActiveResize(null);
      setAnnouncement(
        `${DASHBOARD_CARDS[cardId].title} resize saved at ${describeCardSize(activeResize.currentSize)}.`,
      );
      return;
    }

    const size = cardSizes[cardId];
    setActiveResize({
      cardId,
      mode: 'keyboard',
      startSize: size,
      currentSize: size,
    });
    setAnnouncement(
      `Resizing ${DASHBOARD_CARDS[cardId].title}. Use arrow keys to change size, Enter or Space to keep it, or Escape to cancel.`,
    );
  }

  function handleResizeKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    cardId: CardId,
  ) {
    if (event.key === 'Escape' && activeResize?.cardId === cardId) {
      event.preventDefault();
      if (activeResize.currentSize !== activeResize.startSize) {
        setCardSizes((current) => ({
          ...current,
          [cardId]: activeResize.startSize,
        }));
      }
      setActiveResize(null);
      setAnnouncement(
        `${DASHBOARD_CARDS[cardId].title} resize cancelled. Its previous size was restored.`,
      );
      return;
    }

    if (activeResize?.cardId === cardId && activeResize.mode === 'keyboard') {
      const columnDelta =
        event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      const rowDelta =
        event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;

      if (columnDelta !== 0 || rowDelta !== 0) {
        event.preventDefault();
        if (columnDelta !== 0 && window.innerWidth < 768) {
          setAnnouncement(
            `${DASHBOARD_CARDS[cardId].title} stays full width on phones. Use up or down to resize its height.`,
          );
          return;
        }

        const requestedSize = {
          columns: activeResize.currentSize.columns + columnDelta,
          rows: activeResize.currentSize.rows + rowDelta,
        };
        const limits = CARD_SIZE_LIMITS[cardId];
        const boundary: ResizeBoundary | null =
          requestedSize.columns < limits.minColumns
            ? 'width-min'
            : requestedSize.columns > limits.maxColumns
              ? 'width-max'
              : requestedSize.rows < limits.minRows
                ? 'height-min'
                : requestedSize.rows > limits.maxRows
                  ? 'height-max'
                  : null;

        if (boundary) {
          playResizeBoundaryFeedback(event.currentTarget, cardId, boundary);
          setAnnouncement(getResizeBoundaryMessage(cardId, boundary));
          return;
        }

        const nextSize = clampCardSize(cardId, requestedSize);
        setCardSizes((current) => ({ ...current, [cardId]: nextSize }));
        setActiveResize({ ...activeResize, currentSize: nextSize });
        setVariedCardSizes(false);
        setAnnouncement(
          `${DASHBOARD_CARDS[cardId].title}: ${describeCardSize(nextSize)}.`,
        );
        return;
      }

      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        setActiveResize(null);
        setAnnouncement(
          `${DASHBOARD_CARDS[cardId].title} resized to ${describeCardSize(activeResize.currentSize)}.`,
        );
        return;
      }
    }

    if (activeResize?.cardId === cardId && activeResize.mode === 'pointer') {
      return;
    }

    if (!activeResize && (event.key === ' ' || event.key === 'Enter')) {
      event.preventDefault();
      const size = cardSizes[cardId];
      setActiveResize({
        cardId,
        mode: 'keyboard',
        startSize: size,
        currentSize: size,
      });
      setAnnouncement(
        `Resizing ${DASHBOARD_CARDS[cardId].title}. Use arrow keys to change size, Enter or Space to keep it, or Escape to cancel.`,
      );
    }
  }

  function toggleVariedCardSizes() {
    const shouldUseVariedSizes = !variedCardSizes;
    setVariedCardSizes(shouldUseVariedSizes);
    setCardSizes(
      shouldUseVariedSizes ? VARIED_CARD_SIZES : DEFAULT_CARD_SIZES,
    );
    setActiveResize(null);
    setAnnouncement(
      shouldUseVariedSizes
        ? 'Varied card sizes loaded. Each card keeps its size when swapped.'
        : 'Card sizes reset to the standard layout.',
    );
  }

  function handleDragStart({ active }: DragStartEvent) {
    const activeId = getCardId(String(active.id));
    if (activeId) {
      setActiveCardId(activeId);
      setAnnouncement(
        `Picked up ${DASHBOARD_CARDS[activeId].title}. Drop it over another card to swap slots.`,
      );
    }
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    setActiveCardId(null);
    const activeId = getCardId(String(active.id));
    const overId = over ? getCardId(String(over.id)) : undefined;

    if (!activeId) {
      setAnnouncement(`No card swap: unrecognized card ${String(active.id)}.`);
      return;
    }

    if (!overId) {
      setAnnouncement(
        `${DASHBOARD_CARDS[activeId].title} stayed in its slot. No card was targeted.`,
      );
      return;
    }

    if (activeId === overId) {
      setAnnouncement(`${DASHBOARD_CARDS[activeId].title} stayed in its slot.`);
      return;
    }

    const activeSlot = DASHBOARD_SLOTS.find(
      (slot) => assignments[slot.id] === activeId,
    );
    const overSlot = DASHBOARD_SLOTS.find(
      (slot) => assignments[slot.id] === overId,
    );

    if (!activeSlot || !overSlot) {
      setAnnouncement(
        `${DASHBOARD_CARDS[activeId].title} stayed in its slot. The target card is not in a dashboard slot.`,
      );
      return;
    }

    setAssignments((current) => swapSlots(current, activeSlot.id, overSlot.id));
    setAnnouncement(
      `${DASHBOARD_CARDS[activeId].title} and ${DASHBOARD_CARDS[overId].title} swapped slots.`,
    );
  }

  function handleKeyboardMove(
    event: KeyboardEvent<HTMLButtonElement>,
    cardId: CardId,
  ) {
    if (!keyboardMove) {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      const currentSlot = DASHBOARD_SLOTS.find(
        (slot) => assignments[slot.id] === cardId,
      );
      if (!currentSlot) return;

      setKeyboardMove({ cardId, targetSlot: currentSlot.id });
      setAnnouncement(
        `Moving ${DASHBOARD_CARDS[cardId].title}. Use arrow keys to choose a slot, Space or Enter to swap, or Escape to cancel.`,
      );
      return;
    }

    if (keyboardMove.cardId !== cardId) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      setKeyboardMove(null);
      setAnnouncement('Move cancelled. The cards stayed in their slots.');
      return;
    }

    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      const sourceSlot = DASHBOARD_SLOTS.find(
        (slot) => assignments[slot.id] === keyboardMove.cardId,
      );
      const targetSlot = keyboardMove.targetSlot;

      if (sourceSlot && sourceSlot.id !== targetSlot) {
        const targetCardId = assignments[targetSlot];
        setAssignments((current) =>
          swapSlots(current, sourceSlot.id, targetSlot),
        );
        setAnnouncement(
          `${DASHBOARD_CARDS[keyboardMove.cardId].title} and ${DASHBOARD_CARDS[targetCardId].title} swapped slots.`,
        );
      } else {
        setAnnouncement(
          `${DASHBOARD_CARDS[keyboardMove.cardId].title} stayed in its slot.`,
        );
      }

      setKeyboardMove(null);
      return;
    }

    const currentIndex = DASHBOARD_SLOTS.findIndex(
      (slot) => slot.id === keyboardMove.targetSlot,
    );
    const columns =
      window.innerWidth >= 1280 ? 3 : window.innerWidth >= 768 ? 2 : 1;
    const indexDelta =
      event.key === 'ArrowRight'
        ? 1
        : event.key === 'ArrowLeft'
          ? -1
          : event.key === 'ArrowDown'
            ? columns
            : event.key === 'ArrowUp'
              ? -columns
              : 0;

    if (indexDelta === 0) return;
    event.preventDefault();
    const nextSlot = DASHBOARD_SLOTS[currentIndex + indexDelta];
    if (!nextSlot) return;

    setKeyboardMove({ ...keyboardMove, targetSlot: nextSlot.id });
    setAnnouncement(
      `${DASHBOARD_CARDS[keyboardMove.cardId].title} targeted dashboard slot ${currentIndex + indexDelta + 1}.`,
    );
  }

  function handleDragCancel(_event: DragCancelEvent) {
    setActiveCardId(null);
    setAnnouncement('Move cancelled. The cards stayed in their slots.');
  }

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <div>
          <h2 className="text-xl font-semibold">A dashboard that rearranges with you</h2>
          <p id="dashboard-resize-help" className="mt-1 text-sm text-muted-foreground">
            Swap cards with the move handle: press Space, choose a slot with
            arrow keys, then press Space or Enter; Escape cancels. Drag the
            bottom-right corner to resize. The dotted guide marks each snap
            point, card-type limits are enforced, and size follows the card
            when it moves. For keyboard resizing, focus the corner handle,
            press Space or Enter, then use arrow keys; press Space or Enter to
            keep the size or Escape to cancel.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p
            id="card-size-help"
            className="text-sm text-muted-foreground"
            aria-live="polite"
          >
            {variedCardSizes
              ? 'Varied card sizes are loaded. Drag a corner or swap cards to compare how each size fits.'
              : 'Try varied-size cards. Drag a bottom-right corner to resize within that card type’s limits; cards stay full width on phones.'}
          </p>
          <Button
            type="button"
            variant={variedCardSizes ? 'secondary' : 'outline'}
            aria-pressed={variedCardSizes}
            aria-describedby="card-size-help"
            data-testid="toggle-varied-card-sizes"
            onClick={toggleVariedCardSizes}
          >
            Varied-size cards
          </Button>
        </div>
      </header>

      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <SortableContext
          items={DASHBOARD_SLOTS.map((slot) => assignments[slot.id])}
          strategy={rectSortingStrategy}
        >
          <div
            data-testid="dashboard-grid"
            role="list"
            aria-label="Rearrangeable dashboard cards"
            className="dashboard-resize-grid relative"
          >
            {DASHBOARD_SLOTS.map((slot, index) => {
              const cardId = assignments[slot.id];

              return (
                <SortableDashboardCard
                  key={cardId}
                  card={DASHBOARD_CARDS[cardId]}
                  slot={slot}
                  slotNumber={index + 1}
                  size={cardSizes[cardId]}
                  reviewed={reviewed}
                  isKeyboardActive={keyboardMove?.cardId === cardId}
                  isKeyboardTarget={keyboardMove?.targetSlot === slot.id}
                  isResizing={activeResize?.cardId === cardId}
                  targetSlotNumber={
                    keyboardMove
                      ? DASHBOARD_SLOTS.findIndex(
                          (candidate) => candidate.id === keyboardMove.targetSlot,
                        ) + 1
                      : undefined
                  }
                  onKeyboardKeyDown={(event) =>
                    handleKeyboardMove(event, cardId)
                  }
                  onResizeHandleClick={() => handleResizeHandleClick(cardId)}
                  onResizePointerDown={(event) =>
                    handleResizePointerDown(event, cardId)
                  }
                  onResizePointerMove={(event) =>
                    handleResizePointerMove(event, cardId)
                  }
                  onResizePointerUp={(event) =>
                    finishPointerResize(event, cardId)
                  }
                  onResizePointerCancel={(event) =>
                    finishPointerResize(event, cardId, true)
                  }
                  onResizeKeyDown={(event) =>
                    handleResizeKeyDown(event, cardId)
                  }
                  onToggleReviewed={() => setReviewed((value) => !value)}
                />
              );
            })}
            {activeResize ? (
              <div
                data-testid="dashboard-resize-canvas"
                className="dashboard-resize-canvas pointer-events-none absolute z-0"
                aria-hidden="true"
              />
            ) : null}
          </div>
        </SortableContext>
        {createPortal(
          <DragOverlay
            dropAnimation={defaultDropAnimation}
            className="pointer-events-none"
            zIndex={1000}
          >
            {activeCardId ? (
              <DashboardCardDragPreview
                card={DASHBOARD_CARDS[activeCardId]}
                reviewed={reviewed}
              />
            ) : null}
          </DragOverlay>,
          document.body,
        )}
      </DndContext>

      <p
        className="sr-only"
        data-testid="dashboard-drag-status"
        role="status"
        aria-live="polite"
      >
        {announcement}
      </p>
    </div>
  );
}