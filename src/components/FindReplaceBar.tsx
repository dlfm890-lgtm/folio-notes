import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Replace, X, CaseSensitive } from 'lucide-react';

interface FindReplaceBarProps {
  open: boolean;
  content: string;
  onClose: () => void;
  onReplaceContent: (nextContent: string, replacedCount: number) => void;
}

export const FindReplaceBar: React.FC<FindReplaceBarProps> = ({
  open,
  content,
  onClose,
  onReplaceContent,
}) => {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [showReplace, setShowReplace] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 30);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const matchCount = useMemo(() => {
    if (!query) return 0;
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, caseSensitive ? 'g' : 'gi');
    return (content.match(regex) || []).length;
  }, [query, content, caseSensitive]);

  if (!open) return null;

  const handleReplaceOne = () => {
    if (!query || matchCount === 0) return;
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, caseSensitive ? '' : 'i');
    const next = content.replace(regex, () => replacement);
    if (next !== content) {
      onReplaceContent(next, 1);
    }
  };

  const handleReplaceAll = () => {
    if (!query || matchCount === 0) return;
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, caseSensitive ? 'g' : 'gi');
    const next = content.replace(regex, () => replacement);
    if (next !== content) {
      onReplaceContent(next, matchCount);
    }
  };

  return (
    <div className="fixed top-14 right-5 z-50 w-[340px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl p-2.5 space-y-2 text-[12.5px] animate-folio-fade-up">
      <div className="flex items-center gap-1.5">
        <Search size={13} className="text-[var(--text-muted)] shrink-0 ml-1" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="문서 내 단어 찾기..."
          className="flex-1 bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] rounded-md px-2 py-1 outline-none focus:border-blue-500 text-[12.5px]"
        />
        <span className="text-[11px] text-[var(--text-muted)] tabular-nums min-w-[44px] text-right">
          {query ? `${matchCount}개` : ''}
        </span>
        <button
          type="button"
          onClick={() => setCaseSensitive((v) => !v)}
          className={`p-1 rounded ${
            caseSensitive
              ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
              : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'
          }`}
          title="대소문자 구분"
        >
          <CaseSensitive size={14} />
        </button>
        <button
          type="button"
          onClick={() => setShowReplace((v) => !v)}
          className={`p-1 rounded ${
            showReplace
              ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
              : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'
          }`}
          title="바꾸기 열기/닫기"
        >
          <Replace size={13} />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
          title="닫기 (Esc)"
        >
          <X size={14} />
        </button>
      </div>

      {showReplace && (
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleReplaceAll();
            }}
            placeholder="바꿀 내용 입력..."
            className="flex-1 bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] rounded-md px-2 py-1 outline-none focus:border-blue-500 text-[12.5px]"
          />
          <button
            type="button"
            disabled={matchCount === 0}
            onClick={handleReplaceOne}
            className="px-2 py-1 rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[11.5px] disabled:opacity-40 shrink-0"
          >
            1개
          </button>
          <button
            type="button"
            disabled={matchCount === 0}
            onClick={handleReplaceAll}
            className="px-2 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11.5px] font-medium disabled:opacity-40 shrink-0"
          >
            모두 바꾸기
          </button>
        </div>
      )}
    </div>
  );
};
