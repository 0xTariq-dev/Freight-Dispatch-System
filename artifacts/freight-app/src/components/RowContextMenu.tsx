import type { ReactNode } from 'react';
import { Eye, Pencil, Trash2 } from 'lucide-react';
import { Link } from 'wouter';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@workspace/askolo-design-system/components/reui/ui/context-menu';

type RowContextMenuProps = {
  href: string;
  children: ReactNode;
  triggerClassName?: string;
  onEdit?: () => void;
  onDelete?: () => void;
};

export function RowContextMenu({
  href,
  children,
  triggerClassName,
  onEdit,
  onDelete,
}: RowContextMenuProps) {
  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={<Link href={href} className={triggerClassName} />}
      >
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuGroup>
          <ContextMenuItem render={<Link href={href} />}>
            <Eye aria-hidden="true" />
            عرض التفاصيل
          </ContextMenuItem>
          {onEdit && (
            <ContextMenuItem onClick={onEdit}>
              <Pencil aria-hidden="true" />
              تعديل
            </ContextMenuItem>
          )}
        </ContextMenuGroup>
        {onDelete && (
          <>
            <ContextMenuSeparator />
            <ContextMenuGroup>
              <ContextMenuItem variant="destructive" onClick={onDelete}>
                <Trash2 aria-hidden="true" />
                حذف
              </ContextMenuItem>
            </ContextMenuGroup>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}
