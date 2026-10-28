import { useEffect, useState, type KeyboardEvent } from 'react';
import type { ReactTable, RowData } from '@tanstack/react-table';
import { ChevronLeftIcon, ChevronRightIcon, MoreHorizontalIcon } from 'lucide-react';
import { Button } from '@workspace/askolo-design-system/components/reui/ui/button';
import { Input } from '@workspace/askolo-design-system/components/reui/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@workspace/askolo-design-system/components/reui/ui/select';
import { dataGridFeatures } from '@workspace/askolo-design-system/components/reui/data-grid/data-grid';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
} from '@/components/reui/ui/pagination';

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
  const pageIndex = table.state.pagination.pageIndex;
  const pageSize = table.state.pagination.pageSize;
  const pageCount = Math.max(table.getPageCount(), 1);
  const [goToPage, setGoToPage] = useState(String(pageIndex + 1));
  const from = recordCount ? pageIndex * pageSize + 1 : 0;
  const to = Math.min((pageIndex + 1) * pageSize, recordCount);

  useEffect(() => setGoToPage(String(pageIndex + 1)), [pageIndex]);

  const jump = () => {
    const page = Number(goToPage);
    if (Number.isInteger(page) && page >= 1 && page <= pageCount) {
      table.setPageIndex(page - 1);
    } else {
      setGoToPage(String(pageIndex + 1));
    }
  };
  const onJumpKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      jump();
    }
  };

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
    <div className="table-pagination">
      <div className="table-pagination-size">
        <span>{labels.rowsPerPage}</span>
        <Select
          value={String(pageSize)}
          onValueChange={(value) => value && table.setPageSize(Number(value))}
        >
          <SelectTrigger size="sm" aria-label={labels.rowsPerPage} className="pagination-size-trigger">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {[5, 10, 25, 50].map((size) => (
              <SelectItem key={size} value={String(size)}>{size}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="table-pagination-controls">
        <span className="table-pagination-info">{labels.paginationInfo({ from, to, count: recordCount })}</span>
        <Pagination className="table-pagination-nav">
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
        <label className="table-pagination-jump">
          <span>انتقال إلى</span>
          <Input
            aria-label="الانتقال إلى الصفحة"
            type="number"
            min={1}
            max={pageCount}
            value={goToPage}
            onChange={(event) => setGoToPage(event.target.value)}
            onKeyDown={onJumpKeyDown}
            className="table-pagination-input"
          />
        </label>
      </div>
    </div>
  );
}