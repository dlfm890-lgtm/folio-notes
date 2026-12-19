import type { ItemProps } from '../types';

type Dates = Pick<ItemProps, 'startDate' | 'dueDate'>;

export default function ScheduleDateFields({ dates, onChange }: {
  dates?: Dates;
  onChange: (patch: Partial<Dates>) => void;
}) {
  const startDate = dates?.startDate || '';
  const dueDate = dates?.dueDate || '';
  const inputClass = 'min-w-0 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-1.5 py-0.5 text-xs focus:border-blue-500';
  return (
    <div className="flex flex-wrap gap-2">
      <label className="min-w-24 flex-1 space-y-0.5 text-xs text-[var(--text-muted)]">
        <span>시작일</span>
        <input aria-label="시작일" type="date" value={startDate} max={dueDate || undefined} className={inputClass}
          onChange={e => {
            if (e.currentTarget.validity.valid) onChange({ startDate: e.currentTarget.value });
          }}
        />
      </label>
      <label className="min-w-24 flex-1 space-y-0.5 text-xs text-[var(--text-muted)]">
        <span>마감일</span>
        <input aria-label="마감일" type="date" value={dueDate} min={startDate || undefined} className={inputClass}
          onChange={e => {
            if (e.currentTarget.validity.valid) onChange({ dueDate: e.currentTarget.value });
          }}
        />
      </label>
    </div>
  );
}
