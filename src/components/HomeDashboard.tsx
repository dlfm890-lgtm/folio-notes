import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckSquare,
  Star,
  Plus,
  FileUp,
  CalendarDays,
  Sparkles,
  LayoutGrid,
  List,
  Table2,
  Search,
  Folder,
  ArrowUpDown,
  Trash2,
} from 'lucide-react';
import { PageDoc } from '../types';
import { COVER_PRESETS } from '../constants/presets';
import { resolveAssetUrl } from '../utils/markdown';

interface HomeDashboardProps {
  pages: PageDoc[];
  onSelectPage: (id: string) => void;
  onTrashPage: (page: PageDoc) => void;
  onOpenNewNote: () => void;
  onImportDocuments: () => void;
  onOpenDailyNote: () => void;
}

type HomeViewMode = 'gallery' | 'list' | 'table';
const HOME_VIEW_MODE_KEY = 'folio_home_view_mode_v1';

function getLocalToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getExcerpt(content: string): string {
  const lines = (content || '').split('\n');
  const out: string[] = [];
  for (const raw of lines) {
    const clean = raw
      .trim()
      .replace(/^>\s*\[!NOTE\].*$/i, '')
      .replace(/^#{1,6}\s+/, '')
      .replace(/^[-*+]\s+(?:\[[ xX]\]\s+)?/, '')
      .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/==([^=]+)==/g, '$1')
      .trim();
    if (clean.length > 3) {
      out.push(clean);
      if (out.join(' ').length >= 110) break;
    }
  }
  return out.join(' ').slice(0, 120);
}

const CARD_TINTS = [
  'from-blue-500/12 via-indigo-500/8 to-transparent',
  'from-emerald-500/12 via-teal-500/8 to-transparent',
  'from-amber-500/14 via-orange-500/8 to-transparent',
  'from-violet-500/12 via-purple-500/8 to-transparent',
  'from-rose-500/12 via-pink-500/8 to-transparent',
  'from-cyan-500/12 via-sky-500/8 to-transparent',
];

function HomeTrashButton({ page, onTrash, className = '' }: {
  page: PageDoc;
  onTrash: (page: PageDoc) => void;
  className?: string;
}) {
  return (
    <button type="button"
      aria-label={`${page.title || '제목 없음'} 휴지통으로 이동`}
      title="휴지통으로 이동"
      className={`shrink-0 rounded-md p-2 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-500 focus-visible:outline focus-visible:outline-2 ${className}`}
      onClick={event => { event.stopPropagation(); onTrash(page); }}>
      <Trash2 size={15} />
    </button>
  );
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  pages,
  onSelectPage,
  onTrashPage,
  onOpenNewNote,
  onImportDocuments,
  onOpenDailyNote,
}) => {
  const [viewMode, setViewMode] = useState<HomeViewMode>(() => {
    try {
      const saved = localStorage.getItem(HOME_VIEW_MODE_KEY);
      if (saved === 'gallery' || saved === 'list' || saved === 'table') return saved;
    } catch {
      // ignore
    }
    return 'gallery';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<string>('__all__');
  const [sortBy, setSortBy] = useState<'updated' | 'title'>('updated');

  const changeViewMode = (next: HomeViewMode) => {
    setViewMode(next);
    try {
      localStorage.setItem(HOME_VIEW_MODE_KEY, next);
    } catch {
      // ignore
    }
  };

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
      .slice(0, 6);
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
          if (out.length >= 8) return out;
        }
      }
    }
    return out;
  }, [activePages]);

  const favorites = useMemo(
    () => activePages.filter((p) => p.isFavorite).slice(0, 6),
    [activePages]
  );

  const uniqueFolders = useMemo(() => {
    const set = new Set<string>();
    for (const p of activePages) {
      if (p.folder) set.add(p.folder);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ko'));
  }, [activePages]);

  const libraryPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activePages.filter((p) => {
      if (selectedFolder !== '__all__') {
        if (selectedFolder === '__root__' && p.folder) return false;
        if (selectedFolder !== '__root__' && p.folder !== selectedFolder) return false;
      }
      if (q) {
        const hay = `${p.title || ''} ${p.folder || ''} ${(p.props?.tags || []).join(' ')} ${(p.content || '').slice(0, 400)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'title') {
        return (a.title || '').localeCompare(b.title || '', 'ko');
      }
      return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
    });
  }, [activePages, selectedFolder, searchQuery, sortBy]);

  return (
    <div className="max-w-[1080px] mx-auto px-6 sm:px-8 py-8 space-y-7">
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
            문서 가져오기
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

      {/* Compact Summary Row (Schedules / Open Todos / Favorites) */}
      {(dueItems.length > 0 || openTodos.length > 0 || favorites.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* 1. Schedules */}
          <section className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50 space-y-2.5">
            <h2 className="font-semibold text-[13px] flex items-center gap-1.5">
              <CalendarClock size={14} className="text-rose-500" />
              <span>예정 · 마감 일정 ({dueItems.length})</span>
            </h2>
            {dueItems.length === 0 ? (
              <div className="text-[12px] text-[var(--text-muted)] py-3 text-center">
                예정된 마감 일정이 없습니다
              </div>
            ) : (
              <div className="space-y-1">
                {dueItems.slice(0, 4).map((item) => {
                  const due = String(item.props?.dueDate || item.yamlMeta?.dueDate || '').slice(0, 10);
                  const isOverdue = due < today;
                  const isToday = due === today;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectPage(item.id)}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-left text-[12px]"
                    >
                      <span className="truncate flex items-center gap-1.5">
                        <span>{item.icon || '📅'}</span>
                        <span className="truncate font-medium">{item.title || '제목 없음'}</span>
                      </span>
                      <span
                        className={`text-[10.5px] px-1.5 py-0.5 rounded-full shrink-0 font-medium ${
                          isOverdue
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            : isToday
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : 'bg-[var(--bg-active)] text-[var(--text-muted)]'
                        }`}
                      >
                        {isToday ? '오늘' : due.slice(5)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 2. Open Todos */}
          <section className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50 space-y-2.5">
            <h2 className="font-semibold text-[13px] flex items-center gap-1.5">
              <CheckSquare size={14} className="text-emerald-500" />
              <span>미완료 할 일 ({openTodos.length})</span>
            </h2>
            {openTodos.length === 0 ? (
              <div className="text-[12px] text-[var(--text-muted)] py-3 text-center">
                미완료 체크리스트가 없습니다 🎉
              </div>
            ) : (
              <div className="space-y-1 max-h-[144px] overflow-y-auto pr-0.5">
                {openTodos.slice(0, 5).map((t, idx) => (
                  <button
                    key={`${t.pageId}-${idx}`}
                    type="button"
                    onClick={() => onSelectPage(t.pageId)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-left text-[12px]"
                  >
                    <span className="truncate">{t.text}</span>
                    <span className="text-[10.5px] text-[var(--text-muted)] shrink-0 truncate max-w-[72px]">
                      {t.pageTitle}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 3. Favorites */}
          <section className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50 space-y-2.5">
            <h2 className="font-semibold text-[13px] flex items-center gap-1.5">
              <Star size={14} className="text-amber-400 fill-amber-400" />
              <span>즐겨찾기 ({favorites.length})</span>
            </h2>
            {favorites.length === 0 ? (
              <div className="text-[12px] text-[var(--text-muted)] py-3 text-center">
                중요한 노트에 ⭐를 눌러 고정해 보세요
              </div>
            ) : (
              <div className="space-y-1">
                {favorites.slice(0, 4).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPage(p.id)}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-left text-[12px]"
                  >
                    <span className="shrink-0">{p.icon || '📄'}</span>
                    <span className="font-medium truncate">{p.title || '제목 없음'}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================= ALL NOTES LIBRARY (Gallery / List / Table) ================= */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[16px] font-bold tracking-tight">내 노트 라이브러리</h2>
            <span className="text-[12px] px-2 py-0.5 rounded-full bg-[var(--bg-active)] text-[var(--text-muted)] font-medium">
              {libraryPages.length}개
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] focus-within:border-blue-500 w-44 sm:w-52">
              <Search size={13} className="text-[var(--text-muted)] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="노트 검색..."
                className="w-full bg-transparent outline-none text-[12px]"
              />
            </div>

            {/* Folder Filter */}
            <select
              value={selectedFolder}
              onChange={(e) => setSelectedFolder(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] text-[12px] outline-none focus:border-blue-500 cursor-pointer max-w-[150px]"
            >
              <option value="__all__">📁 전체 폴더</option>
              <option value="__root__">📄 최상위 (루트)</option>
              {uniqueFolders.map((f) => (
                <option key={f} value={f}>
                  📁 {f}
                </option>
              ))}
            </select>

            {/* Sort */}
            <button
              type="button"
              onClick={() => setSortBy((s) => (s === 'updated' ? 'title' : 'updated'))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] hover:bg-[var(--bg-hover)] text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <ArrowUpDown size={12} />
              {sortBy === 'updated' ? '최신순' : '가나다순'}
            </button>

            {/* View Switcher: Gallery / List / Table */}
            <div className="flex items-center p-0.5 rounded-lg bg-[var(--bg-active)]/60 border border-[var(--border-subtle)] text-[12px]">
              {(
                [
                  { id: 'gallery', label: '갤러리', icon: LayoutGrid },
                  { id: 'list', label: '리스트', icon: List },
                  { id: 'table', label: '표', icon: Table2 },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => changeViewMode(id)}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-all ${
                    viewMode === id
                      ? 'bg-[var(--bg-primary)] text-[var(--text-primary)] font-semibold shadow-sm'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon size={13} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 1. GALLERY VIEW */}
        {viewMode === 'gallery' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {libraryPages.slice(0, 60).map((p, idx) => {
              const coverPreset = COVER_PRESETS.find((c) => c.id === p.cover);
              const isCustomCover = p.cover && !coverPreset;
              const excerpt = getExcerpt(p.content || '');
              const tint = CARD_TINTS[idx % CARD_TINTS.length];
              return (
                <div key={p.id} className="relative min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectPage(p.id)}
                    className="group h-full w-full text-left rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-blue-500/50 hover:shadow-lg hover:-translate-y-0.5 transition-all overflow-hidden flex flex-col"
                  >
                    {/* Visual Cover / Tinted Banner */}
                    <div
                      className={`h-24 w-full relative overflow-hidden flex items-end p-3 ${
                        !coverPreset && !isCustomCover ? `bg-gradient-to-br ${tint} bg-[var(--bg-sidebar)]/60` : ''
                      }`}
                      style={coverPreset ? { background: coverPreset.css } : undefined}
                    >
                      {isCustomCover && (
                        <img
                          src={resolveAssetUrl(p.cover)}
                          alt=""
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      )}
                      <span className="relative z-10 text-[28px] leading-none drop-shadow-sm">
                        {p.icon || (p.type === 'database' ? '🗂️' : '📄')}
                      </span>
                      {p.folder && (
                        <span className="relative z-10 ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-[var(--bg-primary)]/85 backdrop-blur-sm border border-[var(--border-subtle)] text-[var(--text-muted)] max-w-[140px] truncate">
                          <Folder size={10} className="shrink-0 text-amber-500" />
                          <span className="truncate">{p.folder}</span>
                        </span>
                      )}
                    </div>

                    {/* Card Body */}
                    <div className="p-3.5 flex-1 flex flex-col gap-1.5">
                      <div className="font-semibold text-[14px] truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        {p.title || '제목 없음'}
                      </div>
                      <p className="text-[12px] text-[var(--text-muted)] line-clamp-2 leading-relaxed flex-1">
                        {excerpt || '내용 없음'}
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-2 mt-1 border-t border-[var(--border-subtle)]/60 text-[11px] text-[var(--text-muted)]">
                        <div className="flex flex-wrap gap-1 min-w-0">
                          {(p.props?.tags || []).slice(0, 2).map((t) => (
                            <span
                              key={`${p.id}-gt-${t}`}
                              className="px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-600 dark:text-blue-300 text-[10.5px]"
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                        <span className="shrink-0 tabular-nums">
                          {new Date(p.updatedAt).toLocaleDateString('ko-KR', {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </div>
                    </div>
                  </button>
                  <HomeTrashButton page={p} onTrash={onTrashPage}
                    className="absolute right-2 top-2 z-20 bg-[var(--bg-primary)]/95 shadow-sm" />
                </div>
              );
            })}
          </div>
        )}

        {/* 2. LIST VIEW */}
        {viewMode === 'list' && (
          <div className="space-y-1.5">
            {libraryPages.slice(0, 80).map((p) => {
              const excerpt = getExcerpt(p.content || '');
              return (
                <div key={p.id} className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pr-1.5 hover:bg-[var(--bg-hover)]/60">
                  <button
                    type="button"
                    onClick={() => onSelectPage(p.id)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="text-[17px] shrink-0">
                        {p.icon || (p.type === 'database' ? '🗂️' : '📄')}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-[13.5px] truncate group-hover:text-blue-600 dark:group-hover:text-blue-400">
                          {p.title || '제목 없음'}
                        </div>
                        {excerpt && (
                          <div className="text-[11.5px] text-[var(--text-muted)] truncate">
                            {excerpt}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-[11px] text-[var(--text-muted)]">
                      {(p.props?.tags || []).slice(0, 2).map((t) => (
                        <span
                          key={`${p.id}-lt-${t}`}
                          className="hidden sm:inline px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-300"
                        >
                          #{t}
                        </span>
                      ))}
                      {p.folder && (
                        <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--bg-sidebar)]">
                          <Folder size={10} className="text-amber-500" />
                          {p.folder}
                        </span>
                      )}
                      <span className="tabular-nums">
                        {new Date(p.updatedAt).toLocaleDateString('ko-KR', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </div>
                  </button>
                  <HomeTrashButton page={p} onTrash={onTrashPage} />
                </div>
              );
            })}
          </div>
        )}

        {/* 3. TABLE VIEW */}
        {viewMode === 'table' && (
          <div className="rounded-xl border border-[var(--border-subtle)] overflow-hidden bg-[var(--bg-elevated)]">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="bg-[var(--bg-sidebar)] border-b border-[var(--border-subtle)] text-[11.5px] text-[var(--text-muted)]">
                  <th className="py-2.5 px-3.5 font-semibold">제목</th>
                  <th className="py-2.5 px-3 font-semibold w-40">폴더</th>
                  <th className="py-2.5 px-3 font-semibold w-48 hidden sm:table-cell">태그</th>
                  <th className="py-2.5 px-3.5 font-semibold w-28 text-right">수정일</th>
                  <th className="w-10"><span className="sr-only">노트 작업</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {libraryPages.slice(0, 100).map((p) => (
                  <tr
                    key={`tbl-${p.id}`}
                    onClick={() => onSelectPage(p.id)}
                    className="hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-3.5 font-medium">
                      <div className="flex items-center gap-2 min-w-0">
                        <span>{p.icon || (p.type === 'database' ? '🗂️' : '📄')}</span>
                        <span className="truncate">{p.title || '제목 없음'}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[var(--text-muted)]">
                      {p.folder ? (
                        <span className="inline-flex items-center gap-1 text-[11.5px]">
                          <Folder size={11} className="text-amber-500" />
                          <span className="truncate max-w-[120px]">{p.folder}</span>
                        </span>
                      ) : (
                        <span className="opacity-45">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 hidden sm:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {(p.props?.tags || []).slice(0, 3).map((t) => (
                          <span
                            key={`${p.id}-tt-${t}`}
                            className="px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-600 dark:text-blue-300 text-[11px]"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-2.5 px-3.5 text-right text-[var(--text-muted)] tabular-nums text-[11.5px]">
                      {new Date(p.updatedAt).toLocaleDateString('ko-KR')}
                    </td>
                    <td className="px-1.5">
                      <HomeTrashButton page={p} onTrash={onTrashPage} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
