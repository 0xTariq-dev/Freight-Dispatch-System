import type { ReactNode } from 'react';
import { useTable, type ColumnDef } from '@tanstack/react-table';
import {
  DataGrid,
  DataGridContainer,
  dataGridFeatures,
  type DataGridFeatures,
} from '@workspace/askolo-design-system/components/reui/data-grid/data-grid';
import { DataGridPagination } from '@workspace/askolo-design-system/components/reui/data-grid/data-grid-pagination';
import { DataGridScrollArea } from '@workspace/askolo-design-system/components/reui/data-grid/data-grid-scroll-area';
import { DataGridTable } from '@workspace/askolo-design-system/components/reui/data-grid/data-grid-table';
import {
  FrameDescription,
  FrameHeader,
  FrameTitle,
} from '@workspace/askolo-design-system/components/reui/frame';
import {
  CardFrame as Frame,
  CardFramePanel as FramePanel,
} from '@/components/CardSurfaces';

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
}: ReUiDataGridProps<TData>) {
  const table = useTable({
    features: dataGridFeatures,
    data,
    columns,
  });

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
        <DataGridScrollArea orientation="horizontal">
          <DataGridTable />
        </DataGridScrollArea>
      </DataGridContainer>
      <DataGridPagination sizes={[5, 10, 25, 50]} />
    </DataGrid>
  );

  if (!wrapFrame) {
    return (
      <div className={`min-w-0 ${className ?? ''}`}>
        <div className="reui-grid-heading">
          <FrameTitle>{title}</FrameTitle>
          {description && <FrameDescription>{description}</FrameDescription>}
        </div>
        {grid}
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
        {grid}
      </FramePanel>
    </Frame>
  );
}
