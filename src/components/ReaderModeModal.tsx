import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Minus, Plus, Sun, Moon, BookOpen } from 'lucide-react';
import { PageDoc } from '../types';
import { InlineMarkdown } from './InlineMarkdown';
import { ReaderSpeechControls } from './ReaderSpeechControls';

interface ReaderModeModalProps {
  open: boolean;
  page: PageDoc | null;
  onClose: () => void;
}

export const ReaderModeModal: React.FC<ReaderModeModalProps> = ({ open, page, onClose }) => {
  const [fontSize, setFontSize] = useState(24);
  const [darkReader, setDarkReader] = useState(false);
  const [progress, setProgress] = useState(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const articleRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const { lines, estimatedMin } = useMemo(() => {
    const content = page?.content || '';
    const noSpace = content.replace(/\s+/g, '').length;
    return {
      lines: content.split('\n'),
      estimatedMin: Math.max(1, Math.ceil(noSpace / 330)),
    };
  }, [page?.content]);

  if (!open || !page) return null;

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    setProgress(max > 0 ? Math.min(100, Math.round((el.scrollTop / max) * 100)) : 100);
  };

  return (
    <div
      className={`fixed inset-0 z-[120] flex flex-col transition-colors ${
        darkReader ? 'bg-neutral-950 text-neutral-100' : 'bg-[#fdfbf7] text-neutral-900'
      }`}
    >
      {/* Top Progress Bar */}
      <div className="h-1 w-full bg-black/10 dark:bg-white/10 shrink-0">
        <div
          style={{ width: `${progress}%` }}
          className="h-full bg-blue-600 transition-all duration-150"
        />
      </div>

      {/* Controls Bar */}
      <div
        className={`flex items-center justify-between px-6 py-3 border-b shrink-0 ${
          darkReader ? 'border-white/10' : 'border-black/10'
        }`}
      >
        <div className="flex items-center gap-2 text-[13px] font-medium">
          <BookOpen size={15} className="text-blue-500" />
          <span>설교 · 발표 낭독 모드</span>
          <span className="opacity-60">· 예상 낭독 약 {estimatedMin}분</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFontSize((s) => Math.max(16, s - 2))}
            className="px-2.5 py-1 rounded-lg border border-current/20 hover:bg-current/10 text-[12px] flex items-center gap-1"
            title="글자 작게"
          >
            <Minus size={12} /> A
          </button>
          <span className="text-[12px] tabular-nums w-10 text-center">{fontSize}px</span>
          <button
            type="button"
            onClick={() => setFontSize((s) => Math.min(42, s + 2))}
            className="px-2.5 py-1 rounded-lg border border-current/20 hover:bg-current/10 text-[12px] flex items-center gap-1"
            title="글자 크게"
          >
            <Plus size={12} /> A
          </button>

          <button
            type="button"
            onClick={() => setDarkReader((v) => !v)}
            className="p-1.5 rounded-lg border border-current/20 hover:bg-current/10 ml-1"
            title="배경 밝기 전환"
          >
            {darkReader ? <Sun size={14} /> : <Moon size={14} />}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-medium flex items-center gap-1 ml-2"
          >
            <X size={14} />
            닫기 (Esc)
          </button>
        </div>
      </div>

      <ReaderSpeechControls key={page.id} page={page} dark={darkReader} articleRef={articleRef} />

      {/* Reader Content */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-6 py-12"
      >
        <article
          ref={articleRef}
          style={{ fontSize: `${fontSize}px`, lineHeight: 1.85 }}
          className="max-w-[820px] mx-auto space-y-5 folio-font-serif"
        >
          <h1 style={{ fontSize: `${Math.round(fontSize * 1.45)}px` }} className="font-bold leading-tight pb-4 border-b border-current/15">
            {page.icon ? `${page.icon} ` : ''}
            {page.title || '제목 없음'}
          </h1>

          {lines.map((line, i) => {
            const trimmed = line.trim();
            if (!trimmed) return <div key={i} className="h-2" />;
            if (trimmed.startsWith('### ')) {
              return (
                <h3 key={i} style={{ fontSize: `${Math.round(fontSize * 1.12)}px` }} className="font-bold pt-3">
                  <InlineMarkdown text={trimmed.slice(4)} />
                </h3>
              );
            }
            if (trimmed.startsWith('## ')) {
              return (
                <h2 key={i} style={{ fontSize: `${Math.round(fontSize * 1.24)}px` }} className="font-bold pt-4 text-blue-600 dark:text-blue-400">
                  <InlineMarkdown text={trimmed.slice(3)} />
                </h2>
              );
            }
            if (trimmed.startsWith('# ')) {
              return (
                <h2 key={i} style={{ fontSize: `${Math.round(fontSize * 1.32)}px` }} className="font-bold pt-5">
                  <InlineMarkdown text={trimmed.slice(2)} />
                </h2>
              );
            }
            if (trimmed.startsWith('> ')) {
              return (
                <blockquote key={i} className="pl-5 border-l-4 border-amber-500/70 italic opacity-90 py-1">
                  <InlineMarkdown text={trimmed.replace(/^>\s*(\[!NOTE\]\s*)?/, '')} />
                </blockquote>
              );
            }
            if (/^[-*+]\s+/.test(trimmed)) {
              return (
                <div key={i} className="pl-5 flex gap-2">
                  <span>•</span>
                  <div className="flex-1">
                    <InlineMarkdown text={trimmed.replace(/^[-*+]\s+(\[[ xX]\]\s+)?/, '')} />
                  </div>
                </div>
              );
            }
            return (
              <p key={i}>
                <InlineMarkdown text={trimmed} />
              </p>
            );
          })}
          <div className="h-32" />
        </article>
      </div>
    </div>
  );
};
