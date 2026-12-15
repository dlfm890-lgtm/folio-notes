import React, { useEffect, useMemo, useState } from 'react';
import { Hash, Search, X, Plus, ArrowUpDown, Folder, FileText, RotateCcw } from 'lucide-react';
import { PageDoc } from '../types';

interface TagExplorerModalProps {
  open: boolean;
  pages: PageDoc[];
  initialTag?: string | null;
  onClose: () => void;
  onSelectPage: (pageId: string) => void;
  onCreateNoteWithTag: (tag?: string) => void;
}

function getPageTags(p: PageDoc): string[] {
  const set = new Set<string>(p.props?.tags || []);
  const rx = /(?:^|\s)#([가-힣a-zA-Z0-9_-]{1,24})/g;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(p.content || '')) !== null) {
    set.add(m[1]);
  }
  return Array.from(set);
}

function getPreviewLine(content: string): string {
  const lines = (content || '').split('\n');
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
      .replace(/(?:^|\s)#[가-힣a-zA-Z0-9_-]+/g, '')
      .trim();
    if (clean.length > 4) return clean.slice(0, 95);
  }
  return '';
}

export const TagExplorerModal: React.FC<TagExplorerModalProps> = ({
  open,
  pages,
  initialTag,
  onClose,
  onSelectPage,
  onCreateNoteWithTag,
}) => {
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagSearch, setTagSearch] = useState('');
  const [noteSearch, setNoteSearch] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'title'>('updated');

  useEffect(() => {
    if (open) {
      setSelectedTags(initialTag ? [initialTag] : []);
      setTagSearch('');
      setNoteSearch('');
    }
  }, [open, initialTag]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const activePages = useMemo(() => pages.filter((p) => !p.isTrashed), [pages]);

  const pageTagIndex = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const p of activePages) {
      map.set(p.id, getPageTags(p));
    }
    return map;
  }, [activePages]);

  const allSortedTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tags of pageTagIndex.values()) {
      for (const t of tags) {
        counts.set(t, (counts.get(t) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [pageTagIndex]);

  const filteredTags = useMemo(() => {
    const q = tagSearch.trim().toLowerCase();
    if (!q) return allSortedTags;
    return allSortedTags.filter(([t]) => t.toLowerCase().includes(q));
  }, [allSortedTags, tagSearch]);

  const matchingNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    const list = activePages.filter((p) => {
      const tags = pageTagIndex.get(p.id) || [];
      if (selectedTags.length > 0 && !selectedTags.every((st) => tags.includes(st))) {
        return false;
      }
      if (q) {
        const hay = `${p.title || ''} ${p.folder || ''} ${(p.content || '').slice(0, 600)} ${tags.join(' ')}`.toLowerCase();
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
  }, [activePages, pageTagIndex, selectedTags, noteSearch, sortBy]);

  if (!open) return null;

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  return (
    <div
      className="fixed inset-0 z-[9990] bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-folio-pop w-full max-w-4xl h-[78vh] max-h-[700px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/60 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Hash size={15} />
            </div>
            <div className="min-w-0">
              <h2 className="text-[14.5px] font-bold leading-tight">태그 탐색기</h2>
              <p className="text-[11.5px] text-[var(--text-muted)]">
                전체 {allSortedTags.length}개 태그 · 여러 태그를 함께 눌러 교차 필터링할 수 있습니다
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
          >
            <X size={16} />
          </button>
        </div>

        {/* 2-Column Body */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Column: Searchable Tag List */}
          <div className="w-60 sm:w-64 border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 flex flex-col min-h-0 shrink-0">
            <div className="p-2.5 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-subtle)] focus-within:border-blue-500">
                <Search size={13} className="text-[var(--text-muted)] shrink-0" />
                <input
                  type="text"
                  value={tagSearch}
                  onChange={(e) => setTagSearch(e.target.value)}
                  placeholder={`${allSortedTags.length}개 태그 검색...`}
                  className="w-full bg-transparent outline-none text-[12px]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
              {filteredTags.length === 0 ? (
                <div className="py-8 text-center text-[12px] text-[var(--text-muted)]">
                  일치하는 태그가 없습니다
                </div>
              ) : (
                filteredTags.map(([tag, count]) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={`te-${tag}`}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[12.5px] text-left transition-colors ${
                        active
                          ? 'bg-blue-600 text-white font-medium shadow-sm'
                          : 'text-[var(--text-primary)]/85 hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <span className="truncate">#{tag}</span>
                      <span
                        className={`text-[11px] px-1.5 py-0.2 rounded-full tabular-nums shrink-0 ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-[var(--bg-active)] text-[var(--text-muted)]'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Matching Notes */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            {/* Active Tag Pills + In-Result Search + Sort */}
            <div className="p-3 border-b border-[var(--border-subtle)] space-y-2 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  {selectedTags.length === 0 ? (
                    <span className="text-[12.5px] font-semibold">
                      전체 노트 ({matchingNotes.length})
                    </span>
                  ) : (
                    <>
                      {selectedTags.map((t) => (
                        <span
                          key={`sel-${t}`}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-[12px] font-medium"
                        >
                          #{t}
                          <button
                            type="button"
                            onClick={() => toggleTag(t)}
                            className="hover:opacity-75"
                          >
                            <X size={11} />
                          </button>
                        </span>
                      ))}
                      <span className="text-[12px] text-[var(--text-muted)] font-medium">
                        {matchingNotes.length}개
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedTags([])}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        <RotateCcw size={11} />
                        초기화
                      </button>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const primaryTag = selectedTags[0];
                    onClose();
                    onCreateNoteWithTag(primaryTag);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[12px] font-medium shrink-0"
                >
                  <Plus size={13} />
                  {selectedTags[0] ? `#${selectedTags[0]} 새 노트` : '새 노트'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex-1 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] focus-within:border-blue-500">
                  <Search size={13} className="text-[var(--text-muted)] shrink-0" />
                  <input
                    type="text"
                    value={noteSearch}
                    onChange={(e) => setNoteSearch(e.target.value)}
                    placeholder="결과 내 제목 · 본문 검색..."
                    className="w-full bg-transparent outline-none text-[12.5px]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setSortBy((s) => (s === 'updated' ? 'title' : 'updated'))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                >
                  <ArrowUpDown size={12} />
                  {sortBy === 'updated' ? '최신순' : '가나다순'}
                </button>
              </div>
            </div>

            {/* Notes List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {matchingNotes.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12 text-[var(--text-muted)]">
                  <FileText size={28} className="opacity-40 mb-2" />
                  <div className="text-[13px] font-medium">조건에 맞는 노트가 없습니다</div>
                </div>
              ) : (
                matchingNotes.map((p) => {
                  const preview = getPreviewLine(p.content || '');
                  const tags = pageTagIndex.get(p.id) || [];
                  const dateStr = p.updatedAt
                    ? new Date(p.updatedAt).toLocaleDateString('ko-KR', {
                        month: 'short',
                        day: 'numeric',
                      })
                    : '';
                  return (
                    <button
                      key={`tn-${p.id}`}
                      type="button"
                      onClick={() => {
                        onSelectPage(p.id);
                        onClose();
                      }}
                      className="w-full text-left p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-blue-500/45 hover:bg-[var(--bg-hover)]/60 transition-all group"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[15px] shrink-0">{p.icon || '📄'}</span>
                          <span className="font-semibold text-[13.5px] truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                            {p.title || '제목 없음'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-[11px] text-[var(--text-muted)]">
                          {p.folder && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--bg-sidebar)]">
                              <Folder size={10} />
                              {p.folder}
                            </span>
                          )}
                          <span>{dateStr}</span>
                        </div>
                      </div>
                      {preview && (
                        <p className="text-[12px] text-[var(--text-muted)] truncate mb-1.5">
                          {preview}
                        </p>
                      )}
                      {tags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {tags.slice(0, 6).map((t) => (
                            <span
                              key={`${p.id}-t-${t}`}
                              className={`px-1.5 py-0.2 rounded text-[10.5px] ${
                                selectedTags.includes(t)
                                  ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300 font-medium'
                                  : 'bg-[var(--bg-sidebar)] text-[var(--text-muted)]'
                              }`}
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
