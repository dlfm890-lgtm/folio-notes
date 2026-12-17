import { useState } from 'react';
import type { ItemProps, PageDoc } from '../types';
import { koreanHoliday } from '../utils/koreanHolidays';

const DAY = 86_400_000;
const iso = (date: Date) => date.toISOString().slice(0, 10);

export default function GanttView({ items, onDates, onOpen }: {
  items: PageDoc[];
  onDates: (item: PageDoc, dates: Partial<ItemProps>) => void;
  onOpen: (id: string) => void;
}) {
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return Date.UTC(now.getFullYear(), now.getMonth(), 1);
  });
  const viewing = new Date(month);
  const monthAt = (offset: number) => Date.UTC(viewing.getUTCFullYear(), viewing.getUTCMonth() + offset, 1);
  const days = (monthAt(1) - month) / DAY;
  const monthStart = iso(viewing);
  const monthEnd = iso(new Date(monthAt(1) - DAY));
  const labels = Array.from({ length: days }, (_, index) => {
    const date = new Date(month + index * DAY);
    return { holiday: koreanHoliday(iso(date)), weekend: [0, 6].includes(date.getUTCDay()) };
  });
  return <section className="space-y-3">
    <div className="flex items-center gap-3 text-sm">
      <button type="button" aria-label="이전 달" onClick={() => setMonth(monthAt(-1))}>‹</button>
      <strong>{viewing.getUTCFullYear()}년 {viewing.getUTCMonth() + 1}월</strong>
      <button type="button" aria-label="다음 달" onClick={() => setMonth(monthAt(1))}>›</button>
    </div>
    <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
      <div className="min-w-[880px] text-xs">
        <div className="flex items-center bg-[var(--bg-sidebar)]">
          <div className="w-72 shrink-0 px-3 py-2">항목 · 시작일 · 마감일</div>
          {labels.map(({holiday, weekend}, i) => <span key={i} title={holiday} className={`flex-1 text-center ${holiday || weekend ? 'text-rose-500' : ''}`}>{i + 1}</span>)}
        </div>
        {items.length === 0 && <p className="p-3 text-[var(--text-muted)]">표시할 항목이 없습니다.</p>}
        {items.map(item => {
          const start = item.props?.startDate || item.props?.dueDate || '';
          const end = item.props?.dueDate || item.props?.startDate || '';
          const visible = start && end && start <= end && start <= monthEnd && end >= monthStart;
          const first = visible ? (Date.parse(start < monthStart ? monthStart : start) - month) / DAY : 0;
          const last = visible ? (Date.parse(end > monthEnd ? monthEnd : end) - month) / DAY + 1 : 0;
          return <div key={item.id} className="flex border-t border-[var(--border-subtle)]">
            <div className="w-72 shrink-0 space-y-1 px-3 py-2">
              <button type="button" className="block max-w-full truncate text-left font-medium hover:underline" onClick={() => onOpen(item.id)}>{item.title || '제목 없음'}</button>
              <div className="flex gap-2">
                <input type="date" aria-label="시작일" max={item.props?.dueDate || undefined} value={item.props?.startDate || ''} onChange={e => {
                  if (e.currentTarget.validity.valid) onDates(item, { startDate: e.currentTarget.value });
                }} className="min-w-0 bg-transparent" />
                <input type="date" aria-label="마감일" min={item.props?.startDate || undefined} value={item.props?.dueDate || ''} onChange={e => {
                  if (e.currentTarget.validity.valid) onDates(item, { dueDate: e.currentTarget.value });
                }} className="min-w-0 bg-transparent" />
              </div>
            </div>
            <div className="relative flex flex-1">
              {labels.map(({holiday, weekend}, i) => <span key={i} className={`flex-1 border-l border-[var(--border-subtle)] ${holiday || weekend ? 'bg-rose-500/5' : ''}`} />)}
              {visible && Number.isFinite(first + last) && <button type="button" title={`${item.title} · ${start} ~ ${end}`}
                onClick={() => onOpen(item.id)} style={{ left: first / days * 100 + '%', width: (last - first) / days * 100 + '%' }}
                className={`absolute top-1/2 h-5 -translate-y-1/2 truncate rounded px-1 text-white ${item.props?.done ? 'bg-emerald-600' : 'bg-blue-600'}`}>{item.title}</button>}
            </div>
          </div>;
        })}
      </div>
    </div>
  </section>;
}
