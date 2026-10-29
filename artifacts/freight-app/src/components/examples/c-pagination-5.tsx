import type { ReactTable, RowData } from '@tanstack/react-table';
import { ChevronLeftIcon, ChevronRightIcon, MoreHorizontalIcon } from 'lucide-react';
import { Button } from '@workspace/askolo-design-system/components/reui/ui/button';
import { dataGridFeatures } from '@workspace/askolo-design-system/components/reui/data-grid/data-grid';
import { AlignedSelect } from '@/components/AlignedSelect';
import { translateText, useLanguage } from '@/i18n';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
} from '@workspace/askolo-design-system/components/ui/pagination';

type C5PaginationProps<TData extends RowData> = {
  table: ReactTable<typeof dataGridFeatures, TData>;
  recordCount: number;
  labels: {
    rowsPerPage: string;
    previousPage: string;
    nextPage: string;
    paginationInfo: (values: { from: number; to: number; count: number }) => string;
    goToPage: (page: number) => string;
  };
};

export function C5Pagination<TData extends RowData>({
  table,
  recordCount,
  labels,
}: C5PaginationProps<TData>) {
  const { direction, locale } = useLanguage();
  const pageIndex = table.state.pagination.pageIndex;
  const pageSize = table.state.pagination.pageSize;
  const pageCount = Math.max(table.getPageCount(), 1);
  const from = recordCount ? pageIndex * pageSize + 1 : 0;
  const to = Math.min((pageIndex + 1) * pageSize, recordCount);

  const visiblePages: Array<number | null> = pageCount <= 7
    ? Array.from({ length: pageCount }, (_, index) => index)
    : pageIndex <= 2
      ? [0, 1, 2, 3, 4, null, pageCount - 1]
      : pageIndex >= pageCount - 3
        ? [0, null, pageCount - 5, pageCount - 4, pageCount - 3, pageCount - 2, pageCount - 1]
        : [0, null, pageIndex - 1, pageIndex, pageIndex + 1, null, pageCount - 1];

  const gapTarget = (index: number) => {
    const previous = visiblePages[index - 1] ?? 0;
    const next = visiblePages[index + 1] ?? pageCount - 1;
    return Math.floor((previous + next) / 2);
  };

  return (
    <div className="table-pagination" dir={direction}>
      <div className="table-pagination-size">
        <span>{labels.rowsPerPage}</span>
        <AlignedSelect
          value={String(pageSize)}
          onValueChange={(value) => value && table.setPageSize(Number(value))}
          ariaLabel={labels.rowsPerPage}
          className="pagination-size-trigger"
          size="sm"
          options={[5, 10, 25, 50].map((size) => ({ value: String(size), label: String(size) }))}
        />
      </div>
      <div className="table-pagination-controls">
        <span className="table-pagination-info">{labels.paginationInfo({ from, to, count: recordCount })}</span>
        <Pagination aria-label={translateText('ترقيم الصفحات', locale)} className="table-pagination-nav">
          <PaginationContent>
            <PaginationItem>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="rtl:rotate-180"
                aria-label={labels.previousPage}
                disabled={!table.getCanPreviousPage()}
                onClick={() => table.previousPage()}
              >
                <ChevronLeftIcon aria-hidden="true" />
              </Button>
            </PaginationItem>
            {visiblePages.map((page, index) => page === null
              ? (
                <PaginationItem key={`ellipsis-${index}`}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={labels.goToPage(gapTarget(index) + 1)}
                    onClick={() => table.setPageIndex(gapTarget(index))}
                  >
                    <MoreHorizontalIcon aria-hidden="true" />
                  </Button>
                </PaginationItem>
              )
              : (
                <PaginationItem key={page}>
                  <Button
                    type="button"
                    variant={page === pageIndex ? 'outline' : 'ghost'}
                    size="icon-sm"
                    aria-label={labels.goToPage(page + 1)}
                    aria-current={page === pageIndex ? 'page' : undefined}
                    onClick={() => table.setPageIndex(page)}
                  >
                    {page + 1}
                  </Button>
                </PaginationItem>
              ))}
            <PaginationItem>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="rtl:rotate-180"
                aria-label={labels.nextPage}
                disabled={!table.getCanNextPage()}
                onClick={() => table.nextPage()}
              >
                <ChevronRightIcon aria-hidden="true" />
              </Button>
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>
    </div>
  );
}