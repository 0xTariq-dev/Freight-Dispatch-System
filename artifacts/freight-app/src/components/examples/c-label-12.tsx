import { cloneElement, isValidElement, useId, useState, type ReactElement, type ReactNode } from 'react';
import { CheckIcon, PencilIcon } from 'lucide-react';
import { Button } from '@workspace/askolo-design-system/components/reui/ui/button';
import { Label } from '@workspace/askolo-design-system/components/reui/ui/label';
import { useLanguage } from '@/i18n';

type InlineEditFieldProps = {
  label: string;
  value: ReactNode;
  children: ReactNode;
  inlineEditing?: boolean;
  className?: string;
};

export function InlineEditField({
  label,
  value,
  children,
  inlineEditing = false,
  className,
}: InlineEditFieldProps) {
  const { locale } = useLanguage();
  const id = useId();
  const labelId = useId();
  const [isEditing, setIsEditing] = useState(false);
  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<{ id?: string; 'aria-labelledby'?: string }>, {
        id,
        'aria-labelledby': labelId,
      })
    : children;

  return (
    <div className={`inline-edit-field ${className ?? ''}`}>
      <div className="inline-edit-heading">
        <Label id={labelId} htmlFor={id} className="field-label">{label}</Label>
        {inlineEditing && (
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label={locale === 'en'
              ? (isEditing ? `Save ${label}` : `Edit ${label}`)
              : (isEditing ? `تثبيت حقل ${label}` : `تعديل حقل ${label}`)}
            aria-pressed={isEditing}
            onClick={() => setIsEditing((editing) => !editing)}
          >
            {isEditing ? <CheckIcon aria-hidden="true" /> : <PencilIcon aria-hidden="true" />}
          </Button>
        )}
      </div>
      {inlineEditing && !isEditing
        ? <p className="inline-edit-value">{value || '—'}</p>
        : control}
    </div>
  );
}