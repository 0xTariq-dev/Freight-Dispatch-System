import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@workspace/askolo-design-system/components/reui/ui/select';
import { useLanguage } from '@/i18n';

export type SelectOption = {
  value: string;
  label: string;
};

type AlignedSelectProps = {
  value: string | null;
  onValueChange: (value: string | null) => void;
  options: SelectOption[];
  placeholder?: string;
  id?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  className?: string;
  size?: 'sm' | 'default';
  required?: boolean;
  disabled?: boolean;
};

export function AlignedSelect({
  value,
  onValueChange,
  options,
  placeholder,
  id,
  ariaLabel,
  ariaLabelledBy,
  className,
  size = 'default',
  required = false,
  disabled = false,
}: AlignedSelectProps) {
  const { direction } = useLanguage();

  return (
    <Select value={value} onValueChange={onValueChange} required={required}>
      <SelectTrigger
        id={id}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={className}
        size={size}
        disabled={disabled}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent
        side="bottom"
        sideOffset={4}
        align={direction === 'rtl' ? 'end' : 'start'}
        alignOffset={0}
        alignItemWithTrigger={false}
        className="aligned-select-popup"
        style={{
          width: 'var(--anchor-width)',
          minWidth: 'var(--anchor-width)',
          maxWidth: 'var(--available-width)',
        }}
      >
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
