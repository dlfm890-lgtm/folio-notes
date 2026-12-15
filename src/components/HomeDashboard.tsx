import React, { useMemo } from 'react';
import {
  CalendarClock,
  CheckSquare,
  Star,
  Clock,
  Plus,
  FileUp,
  CalendarDays,
  Sparkles,
} from 'lucide-react';
import { PageDoc } from '../types';

interface HomeDashboardProps {
  pages: PageDoc[];
  onSelectPage: (id: string) => void;
  onOpenNewNote: () => void;
  onImportDocuments: () => void;
  onOpenDailyNote: () => void;
}

function getLocalToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  pages,
  onSelectPage,
  onOpenNewNote,
  onImportDocuments,
  onOpenDailyNote,
}) => {
  const activePages = useMemo(() => pages.filter((p) => !p.isTrashed), [pages]);
  const today = getLocalToday();

  const dueItems = useMemo(() => {
    return activePages
      .filter((p) => {
        const due = p.props?.dueDate || p.yamlMeta?.dueDate;
        const done = Boolean(p.props?.done) || p.props?.status === '완료';
        return Boolean(due) && !done;
      })
      .sort((a, b) =>
        String(a.props?.dueDate || a.yamlMeta?.dueDate || '').localeCompare(
          String(b.props?.dueDate || b.yamlMeta?.dueDate || '')
        )
      )
      .slice(0, 8);
  }, [activePages]);

  const openTodos = useMemo(() => {
    const out: Array<{ pageId: string; pageTitle: string; icon: string | null; text: string }> = [];
    for (const p of activePages) {
      const lines = (p.content || '').split('\n');
      for (const line of lines) {
        const m = line.match(/^\s*-\s+\[\s\]\s+(.+)$/);
        if (m && m[1].trim()) {
          out.push({
            pageId: p.id,
            pageTitle: p.title || '제목 없음',
            icon: p.icon,
            text: m[1].trim(),
          });
          if (out.length >= 12) return out;
        }
      }
    }
    return out;
  }, [activePages]);

  const recentPages = useMemo(() => {
    return [...activePages]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 8);
  }, [activePages]);

  const favorites = useMemo(
    () => activePages.filter((p) => p.isFavorite).slice(0, 8),
    [activePages]
  );

  return (
    <div className="max-w-[980px] mx-auto px-8 py-9 space-y-7 animate-folio-fade-up">
      {/* Greeting & Quick Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12px] font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1.5 mb-1">
            <Sparkles size={13} />
            <span>{today} · 나만의 로컬 지식 워크스페이스</span>
          </div>
          <h1 className="text-[26px] font-bold tracking-tight">홈 대시보드</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenNewNote}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[12.5px] font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <Plus size={14} />
            분류별 새 노트
          </button>
          <button
            type="button"
            onClick={onImportDocuments}
            className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium flex items-center gap-1.5"
          >
            <FileUp size={14} className="text-emerald-500" />
            문서 가져오기 (.hwpx · .docx · .pdf)
          </button>
          <button
            type="button"
            onClick={onOpenDailyNote}
            className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium flex items-center gap-1.5"
          >
            <CalendarDays size={14} className="text-amber-500" />
            오늘의 노트
          </button>
        </div>
      </div>

      {/* Main 2-Column Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* 1. Upcoming & Overdue Schedules */}
        <section className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-[14px] flex items-center gap-1.5">
              <CalendarClock size={15} className="text-rose-500" />
              <span>예정 · 마감 일정 ({dueItems.length})</span>
            </h2>
          </div>
          {dueItems.length === 0 ? (
            <div className="text-[12.5px] text-[var(--text-muted)] py-4 text-center">
              예정된 마감 일정이 없습니다.
            </div>
          ) : (
            <div className="space-y-1.5">
              {dueItems.map((item) => {
                const due = String(item.props?.dueDate || item.yamlMeta?.dueDate || '').slice(0, 10);
                const isOverdue = due < today;
                const isToday = due === today;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectPage(item.id)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-left text-[13px]"
                  >
                    <span className="truncate flex items-center gap-2">
                      <span>{item.icon || '📅'}</span>
                      <span className="truncate font-medium">{item.title || '제목 없음'}</span>
                    </span>
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full shrink-0 font-medium ${
                        isOverdue
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          : isToday
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          : 'bg-[var(--bg-active)] text-[var(--text-muted)]'
                      }`}
                    >
                      {isToday ? '오늘 마감' : isOverdue ? `지연 ${due}` : due}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* 2. Open Checklists across entire vault */}
        <section className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50 space-y-3">
          <h2 className="font-semibold text-[14px] flex items-center gap-1.5">
            <CheckSquare size={15} className="text-emerald-500" />
            <span>미완료 할 일 모아보기 ({openTodos.length})</span>
          </h2>
          {openTodos.length === 0 ? (
            <div className="text-[12.5px] text-[var(--text-muted)] py-4 text-center">
              미완료 체크리스트가 없습니다. 🎉
            </div>
          ) : (
            <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
              {openTodos.map((t, idx) => (
                <button
                  key={`${t.pageId}-${idx}`}
                  type="button"
                  onClick={() => onSelectPage(t.pageId)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-left text-[12.5px]"
                >
                  <span className="truncate">{t.text}</span>
                  <span className="text-[11px] text-[var(--text-muted)] shrink-0 truncate max-w-[110px]">
                    {t.icon || '📄'} {t.pageTitle}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* 3. Recently Edited Notes */}
        <section className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50 space-y-3">
          <h2 className="font-semibold text-[14px] flex items-center gap-1.5">
            <Clock size={15} className="text-blue-500" />
            <span>최근 열어본 · 수정한 노트</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {recentPages.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPage(p.id)}
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-left text-[12.5px] min-w-0"
              >
                <span className="shrink-0">{p.icon || '📄'}</span>
                <div className="min-w-0 flex-1">
                  <div className="font-medium truncate">{p.title || '제목 없음'}</div>
                  <div className="text-[10.5px] text-[var(--text-muted)] truncate">
                    {p.folder ? `/${p.folder}` : '루트'} · {new Date(p.updatedAt).toLocaleDateString('ko-KR')}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* 4. Favorites */}
        <section className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50 space-y-3">
          <h2 className="font-semibold text-[14px] flex items-center gap-1.5">
            <Star size={15} className="text-amber-400 fill-amber-400" />
            <span>즐겨찾기 ({favorites.length})</span>
          </h2>
          {favorites.length === 0 ? (
            <div className="text-[12.5px] text-[var(--text-muted)] py-4 text-center">
              중요한 노트 상단의 ⭐ 버튼을 눌러 고정해 보세요.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {favorites.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPage(p.id)}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-left text-[12.5px] min-w-0"
                >
                  <span className="shrink-0">{p.icon || '📄'}</span>
                  <span className="font-medium truncate">{p.title || '제목 없음'}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
