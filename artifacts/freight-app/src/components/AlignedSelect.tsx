import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@workspace/askolo-design-system/components/reui/ui/select';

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
}: AlignedSelectProps) {
  return (
    <Select value={value} onValueChange={onValueChange} required={required}>
      <SelectTrigger
        id={id}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={className}
        size={size}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent
        align="start"
        alignItemWithTrigger
        style={{ minWidth: 'var(--anchor-width)' }}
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
