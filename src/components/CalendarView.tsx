import { useState } from 'react';
import type { DragEvent } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { ItemProps, PageDoc } from '../types';
import { koreanHoliday } from '../utils/koreanHolidays';
import { addCalendarDays, layoutCalendarWeek, scheduleRange, shiftSchedule } from '../../electron/modules/scheduleDates.mjs';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const localDay = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  .map((part, i) => String(part).padStart(i ? 2 : 4, '0')).join('-');

export default function CalendarView({ items, onCreate, onDates, onOpen, styleOf }: {
  items: PageDoc[];
  onCreate: (dates: Partial<ItemProps>) => void;
  onDates: (item: PageDoc, dates: Partial<ItemProps>) => void;
  onOpen: (id: string) => void;
  styleOf: (item: PageDoc) => string;
}) {
  const now = new Date();
  const today = localDay(now);
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [drag, setDrag] = useState<{ item: PageDoc; date: string } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const monthStart = localDay(month);
  const first = addCalendarDays(monthStart, -month.getDay());
  const ranges = items.flatMap(item => {
    const range = scheduleRange(item.props);
    return range ? [{ ...range, item }] : [];
  });
  const stepMonth = (step: number) => setMonth(value => new Date(value.getFullYear(), value.getMonth() + step, 1));
  const stopDrag = () => { setDrag(null); setOver(null); };
  const dayAtPointer = (event: DragEvent<HTMLElement>, weekStart: string) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const column = Math.floor((event.clientX - bounds.left) * 7 / bounds.width);
    return addCalendarDays(weekStart, Math.max(0, Math.min(6, column)));
  };

  return (
    <section className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/60 px-4 py-3">
        <h2 className="font-semibold">{month.getFullYear()}년 {month.getMonth() + 1}월</h2>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setMonth(new Date(now.getFullYear(), now.getMonth(), 1))}
            className="rounded-md border border-[var(--border-subtle)] px-2 py-1 text-xs hover:bg-[var(--bg-hover)]">오늘</button>
          <button type="button" aria-label="이전 달" onClick={() => stepMonth(-1)} className="rounded-md p-1.5 hover:bg-[var(--bg-hover)]"><ChevronLeft size={15} /></button>
          <button type="button" aria-label="다음 달" onClick={() => stepMonth(1)} className="rounded-md p-1.5 hover:bg-[var(--bg-hover)]"><ChevronRight size={15} /></button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <div className="min-w-[480px]">
          <div className="grid grid-cols-7 bg-[var(--bg-sidebar)]/30 text-center text-xs font-medium">
            {WEEKDAYS.map((name, index) => <div key={name} className={`py-2 ${index === 0 ? 'text-rose-500' : index === 6 ? 'text-blue-500' : 'text-[var(--text-muted)]'}`}>{name}</div>)}
          </div>
          {Array.from({ length: 6 }, (_, week) => {
            const weekStart = addCalendarDays(first, week * 7);
            const days = Array.from({ length: 7 }, (_, day) => addCalendarDays(weekStart, day));
            const segments = layoutCalendarWeek(ranges, weekStart, days[6]);
            return (
              <div key={weekStart} className="relative grid min-h-28 grid-cols-7 content-start gap-y-1 border-t border-[var(--border-subtle)] pb-2"
                onDragOver={e => {
                  if (!drag) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  setOver(dayAtPointer(e, weekStart));
                }}
                onDragLeave={e => {
                  if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setOver(null);
                }}
                onDrop={e => {
                  if (!drag) return;
                  e.preventDefault();
                  onDates(drag.item, shiftSchedule(drag.item.props, drag.date, dayAtPointer(e, weekStart)));
                  stopDrag();
                }}>
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-cols-7 divide-x divide-[var(--border-subtle)]">
                  {days.map(day => <div key={day} className={over === day ? 'bg-blue-500/15' : day.slice(0, 7) !== monthStart.slice(0, 7) ? 'bg-[var(--bg-sidebar)]/45' : ''} />)}
                </div>
                {days.map(day => {
                  const holiday = koreanHoliday(day);
                  return (
                    <div key={day} className="group relative row-start-1 min-w-0 px-1.5 pt-1.5 text-xs">
                      <div className="flex items-center justify-between gap-1">
                        <span className={`grid h-6 w-6 place-items-center rounded-full ${day === today ? 'bg-rose-500 text-white' : 'text-[var(--text-muted)]'}`}>{Number(day.slice(-2))}</span>
                        <button type="button" onClick={() => onCreate({ startDate: day, dueDate: day })}
                          className="rounded p-0.5 text-[var(--text-muted)] opacity-60 hover:bg-[var(--bg-active)] hover:opacity-100 focus:opacity-100"
                          aria-label={`${day}에 일정 추가`}><Plus size={14} /></button>
                      </div>
                      {holiday && <p className="break-words text-[11px] font-medium text-rose-600 dark:text-rose-400">{holiday}</p>}
                    </div>
                  );
                })}
                {segments.map(({ item, start, end, visibleStart, visibleEnd, lane }) => {
                  const title = item.title || '제목 없음';
                  const label = `${title} · ${start === end ? start : `${start} ~ ${end}`}`;
                  return (
                    <button type="button" key={item.id} draggable title={label} aria-label={label}
                      onClick={() => onOpen(item.id)}
                      onDragStart={e => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', item.id);
                        const bounds = e.currentTarget.getBoundingClientRect();
                        const count = days.indexOf(visibleEnd) - days.indexOf(visibleStart) + 1;
                        const offset = Math.max(0, Math.min(count - 1, Math.floor((e.clientX - bounds.left) * count / bounds.width)));
                        setDrag({ item, date: addCalendarDays(visibleStart, offset) });
                      }}
                      onDragEnd={stopDrag}
                      style={{ gridColumn: `${days.indexOf(visibleStart) + 1} / ${days.indexOf(visibleEnd) + 2}`, gridRow: lane + 2 }}
                      className={`relative flex min-w-0 items-center gap-1 border border-current/15 px-1.5 py-1 text-left text-[11.5px] font-medium hover:brightness-95 ${styleOf(item)} ${visibleStart === start ? 'ml-1 rounded-l-md' : ''} ${visibleEnd === end ? 'mr-1 rounded-r-md' : ''}`}>
                      <span className="shrink-0">{visibleStart === start ? item.icon || '📄' : '‹'}</span>
                      <span className={`flex-1 truncate ${item.props?.done ? 'line-through opacity-70' : ''}`}>{title}</span>
                      {visibleEnd !== end && <span aria-hidden="true">›</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
