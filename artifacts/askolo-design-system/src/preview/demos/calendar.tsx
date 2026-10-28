import { useState } from 'react';
import { Calendar } from '../../components/reui/ui/calendar';

export function CalendarDemo() {
  const [selected, setSelected] = useState<Date | undefined>(
    new Date(2026, 6, 20),
  );

  return (
    <div className="w-fit max-w-full overflow-x-auto rounded-xl border bg-card p-2">
      <Calendar
        mode="single"
        defaultMonth={new Date(2026, 6, 1)}
        selected={selected}
        onSelect={setSelected}
      />
    </div>
  );
}
