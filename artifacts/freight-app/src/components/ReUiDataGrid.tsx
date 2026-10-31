import React, { useState, type ReactNode } from 'react';
import { useTable, type ColumnDef } from '@tanstack/react-table';
import { Ban, Eye, Pencil, Trash2 } from 'lucide-react';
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
import { translateText, useLanguage, type Locale } from '@/i18n';

function getGridLabels(locale: Locale) {
  const t = (text: string) => translateText(text, locale);
  return {
    sortAscending: t('ترتيب تصاعدي'),
    sortDescending: t('ترتيب تنازلي'),
    pinColumnStart: t('تثبيت العمود في البداية'),
    pinColumnEnd: t('تثبيت العمود في النهاية'),
    moveColumnStart: t('نقل العمود للبداية'),
    moveColumnEnd: t('نقل العمود للنهاية'),
    columnsMenu: t('خيارات الأعمدة'),
    unpinColumn: (title: string) => locale === 'ar' ? `إلغاء تثبيت عمود ${title}` : `Unpin column ${title}`,
    toggleColumns: t('إظهار أو إخفاء الأعمدة'),
    rowCreate: t('إضافة صف'),
    pinRow: t('تثبيت الصف'),
    unpinRow: t('إلغاء تثبيت الصف'),
    selectRow: t('تحديد الصف'),
    selectAll: t('تحديد الكل'),
    expandRow: t('توسيع الصف'),
    collapseRow: t('طي الصف'),
    dragToReorder: t('اسحب لإعادة الترتيب'),
    dragToReorderRow: t('اسحب الصف لإعادة الترتيب'),
    reorderingUnavailable: t('إعادة الترتيب غير متاحة'),
    loading: t('جارٍ تحميل البيانات…'),
    empty: t('لا توجد سجلات'),
    allRowsLoaded: t('تم تحميل جميع السجلات'),
    rowsPerPage: t('صفوف في الصفحة'),
    paginationInfo: ({ from, to, count }: { from: number; to: number; count: number }) =>
      locale === 'ar' ? `${from}–${to} من ${count}` : `${from}–${to} of ${count}`,
    previousPage: t('الصفحة السابقة'),
    nextPage: t('الصفحة التالية'),
    goToPage: (page: number) => locale === 'ar' ? `الانتقال إلى الصفحة ${page}` : `Go to page ${page}`,
    paginationEllipsis: t('صفحات إضافية'),
    filterSelectedCount: (count: number) => locale === 'ar' ? `تم تحديد ${count}` : `${count} selected`,
    filterNoResults: t('لا توجد نتائج'),
    filterClear: t('مسح عوامل التصفية'),
    jumpTo: t('انتقال إلى'),
    jumpToPage: t('الانتقال إلى الصفحة'),
  };
}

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
    href?: string;
    onView?: () => void;
    onEdit?: () => void;
    onCancel?: () => void;
    cancelLabel?: string;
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
  const { locale } = useLanguage();
  const labels = getGridLabels(locale);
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
      emptyMessage={typeof emptyMessage === 'string' ? translateText(emptyMessage, locale) : emptyMessage}
      i18n={{ labels }}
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
        <C5Pagination table={table} recordCount={data.length} labels={labels} />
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
            {rowActions.onView ? (
              <ContextMenuItem onClick={rowActions.onView}>
                <Eye aria-hidden="true" />
                {translateText('عرض التفاصيل', locale)}
              </ContextMenuItem>
            ) : rowActions.href ? (
              <ContextMenuItem render={<Link href={rowActions.href} />}>
                <Eye aria-hidden="true" />
                {translateText('عرض التفاصيل', locale)}
              </ContextMenuItem>
            ) : null}
            {rowActions.onEdit && (
              <ContextMenuItem onClick={rowActions.onEdit}>
                <Pencil aria-hidden="true" />
                {translateText('تعديل', locale)}
              </ContextMenuItem>
            )}
          </ContextMenuGroup>
          {rowActions.onDelete && (
            <>
              <ContextMenuSeparator />
              <ContextMenuGroup>
                <ContextMenuItem variant="destructive" onClick={rowActions.onDelete}>
                  <Trash2 aria-hidden="true" />
                  {translateText('حذف', locale)}
                </ContextMenuItem>
              </ContextMenuGroup>
            </>
          )}
          {rowActions.onCancel && (
            <>
              <ContextMenuSeparator />
              <ContextMenuGroup>
                <ContextMenuItem variant="destructive" onClick={rowActions.onCancel}>
                  <Ban aria-hidden="true" />
                  {rowActions.cancelLabel ?? (locale === 'ar' ? 'إلغاء الشحنة' : 'Cancel shipment')}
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
