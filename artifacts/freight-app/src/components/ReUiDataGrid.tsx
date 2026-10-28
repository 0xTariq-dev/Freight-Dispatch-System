import React, { useState, type ReactNode } from 'react';
import { useTable, type ColumnDef } from '@tanstack/react-table';
import { Eye, Pencil, Trash2 } from 'lucide-react';
import {
  DataGrid,
  DataGridContainer,
  dataGridFeatures,
  type DataGridFeatures,
} from '@workspace/askolo-design-system/components/reui/data-grid/data-grid';
import { DataGridScrollArea } from '@workspace/askolo-design-system/components/reui/data-grid/data-grid-scroll-area';
import { DataGridTable } from '@workspace/askolo-design-system/components/reui/data-grid/data-grid-table';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@workspace/askolo-design-system/components/reui/ui/context-menu';
import {
  FrameDescription,
  FrameHeader,
  FrameTitle,
} from '@workspace/askolo-design-system/components/reui/frame';
import {
  CardFrame as Frame,
  CardFramePanel as FramePanel,
} from '@/components/CardSurfaces';
import { C5Pagination } from '@/components/examples/c-pagination-5';
import { Link } from 'wouter';

const arabicGridLabels = {
  sortAscending: 'ترتيب تصاعدي',
  sortDescending: 'ترتيب تنازلي',
  pinColumnStart: 'تثبيت العمود في البداية',
  pinColumnEnd: 'تثبيت العمود في النهاية',
  moveColumnStart: 'نقل العمود للبداية',
  moveColumnEnd: 'نقل العمود للنهاية',
  columnsMenu: 'خيارات الأعمدة',
  unpinColumn: (title: string) => `إلغاء تثبيت عمود ${title}`,
  toggleColumns: 'إظهار أو إخفاء الأعمدة',
  rowCreate: 'إضافة صف',
  pinRow: 'تثبيت الصف',
  unpinRow: 'إلغاء تثبيت الصف',
  selectRow: 'تحديد الصف',
  selectAll: 'تحديد الكل',
  expandRow: 'توسيع الصف',
  collapseRow: 'طي الصف',
  dragToReorder: 'اسحب لإعادة الترتيب',
  dragToReorderRow: 'اسحب الصف لإعادة الترتيب',
  reorderingUnavailable: 'إعادة الترتيب غير متاحة',
  loading: 'جارٍ تحميل البيانات…',
  empty: 'لا توجد سجلات',
  allRowsLoaded: 'تم تحميل جميع السجلات',
  rowsPerPage: 'صفوف في الصفحة',
  paginationInfo: ({ from, to, count }: { from: number; to: number; count: number }) =>
    `${from}–${to} من ${count}`,
  previousPage: 'الصفحة السابقة',
  nextPage: 'الصفحة التالية',
  goToPage: (page: number) => `الانتقال إلى الصفحة ${page}`,
  paginationEllipsis: 'صفحات إضافية',
  filterSelectedCount: (count: number) => `تم تحديد ${count}`,
  filterNoResults: 'لا توجد نتائج',
  filterClear: 'مسح عوامل التصفية',
};

type ReUiDataGridProps<TData extends object> = {
  title: string;
  description?: string;
  data: TData[];
  columns: ColumnDef<DataGridFeatures, TData>[];
  isLoading?: boolean;
  emptyMessage?: ReactNode;
  className?: string;
  wrapFrame?: boolean;
  getRowActions?: (row: TData) => {
    href: string;
    onEdit?: () => void;
    onDelete?: () => void;
  };
};

export function ReUiDataGrid<TData extends object>({
  title,
  description,
  data,
  columns,
  isLoading = false,
  emptyMessage = 'لا توجد سجلات مطابقة',
  className,
  wrapFrame = true,
  getRowActions,
}: ReUiDataGridProps<TData>) {
  const [contextRow, setContextRow] = useState<TData | null>(null);
  const table = useTable({
    features: dataGridFeatures,
    data,
    columns,
  });

  const captureRowContext = (event: React.MouseEvent<HTMLDivElement>) => {
    const rowElement = (event.target as HTMLElement).closest<HTMLTableRowElement>('tbody tr[data-row-id]');
    if (!rowElement) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const rowId = rowElement.dataset.rowId;
    const row = table.getRowModel().rows.find((candidate) => candidate.id === rowId);
    setContextRow(row?.original ?? null);
  };

  const rowActions = contextRow && getRowActions ? getRowActions(contextRow) : undefined;

  const grid = (
    <DataGrid
      table={table}
      recordCount={data.length}
      isLoading={isLoading}
      emptyMessage={emptyMessage}
      i18n={{ labels: arabicGridLabels }}
      tableLayout={{ dense: true, rowBorder: true, headerBackground: true }}
      tableClassNames={{ base: 'min-w-[720px]' }}
    >
      <DataGridContainer>
        <div className="data-grid-table-padding">
          <DataGridScrollArea orientation="horizontal">
            <DataGridTable />
          </DataGridScrollArea>
        </div>
      </DataGridContainer>
      <div className="data-grid-pagination-padding">
        <C5Pagination table={table} recordCount={data.length} labels={arabicGridLabels} />
      </div>
    </DataGrid>
  );

  const gridWithRowMenu = getRowActions ? (
    <ContextMenu open={Boolean(contextRow)} onOpenChange={(open) => { if (!open) setContextRow(null); }}>
      <ContextMenuTrigger
        render={<div className="data-grid-context-surface" onContextMenuCapture={captureRowContext} />}
      >
        {grid}
      </ContextMenuTrigger>
      {rowActions && (
        <ContextMenuContent>
          <ContextMenuGroup>
            <ContextMenuItem render={<Link href={rowActions.href} />}>
              <Eye aria-hidden="true" />
              عرض التفاصيل
            </ContextMenuItem>
            {rowActions.onEdit && (
              <ContextMenuItem onClick={rowActions.onEdit}>
                <Pencil aria-hidden="true" />
                تعديل
              </ContextMenuItem>
            )}
          </ContextMenuGroup>
          {rowActions.onDelete && (
            <>
              <ContextMenuSeparator />
              <ContextMenuGroup>
                <ContextMenuItem variant="destructive" onClick={rowActions.onDelete}>
                  <Trash2 aria-hidden="true" />
                  حذف
                </ContextMenuItem>
              </ContextMenuGroup>
            </>
          )}
        </ContextMenuContent>
      )}
    </ContextMenu>
  ) : grid;

  if (!wrapFrame) {
    return (
      <div className={`min-w-0 ${className ?? ''}`}>
        <div className="reui-grid-heading">
          <FrameTitle>{title}</FrameTitle>
          {description && <FrameDescription>{description}</FrameDescription>}
        </div>
        {gridWithRowMenu}
      </div>
    );
  }

  return (
    <Frame className={`min-w-0 ${className ?? ''}`} spacing="sm">
      <FramePanel className="min-w-0 p-0">
        <FrameHeader>
          <FrameTitle>{title}</FrameTitle>
          {description && <FrameDescription>{description}</FrameDescription>}
        </FrameHeader>
        {gridWithRowMenu}
      </FramePanel>
    </Frame>
  );
}
