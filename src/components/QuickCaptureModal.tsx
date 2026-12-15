import React, { useEffect, useRef, useState } from 'react';
import { Zap, X, CornerDownLeft } from 'lucide-react';
import { fmtShortcut } from '../utils/platform';

interface QuickCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitToDaily: (text: string) => void;
}

export const QuickCaptureModal: React.FC<QuickCaptureModalProps> = ({
  open,
  onClose,
  onSubmitToDaily,
}) => {
  const [text, setText] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      setText('');
      setTimeout(() => ref.current?.focus(), 30);
    }
  }, [open]);

  if (!open) return null;

  const submit = () => {
    if (!text.trim()) return;
    onSubmitToDaily(text.trim());
    setText('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[16vh] bg-black/40 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[540px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 text-[13.5px] font-semibold">
            <Zap size={15} className="text-amber-500" />
            <span>빠른 메모 → 오늘의 노트</span>
            <kbd className="text-[10.5px] px-1.5 py-0.5 rounded bg-[var(--bg-active)] text-[var(--text-muted)] font-mono">
              {fmtShortcut('⌥⇧N')}
            </kbd>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
          >
            <X size={15} />
          </button>
        </div>

        <div className="p-4">
          <textarea
            ref={ref}
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={`떠오른 생각, 할 일, 링크를 바로 적어두세요... (${fmtShortcut('Cmd+Enter')}로 저장)`}
            className="w-full bg-transparent outline-none text-[14.5px] leading-relaxed resize-none placeholder:text-[var(--text-muted)]/60"
          />
        </div>

        <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50 flex items-center justify-between text-[12px] text-[var(--text-muted)]">
          <span>오늘의 노트 하단에 시간과 함께 추가됩니다</span>
          <button
            type="button"
            disabled={!text.trim()}
            onClick={submit}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium disabled:opacity-40"
          >
            <CornerDownLeft size={13} />
            저장 ({fmtShortcut('⌘↵')})
          </button>
        </div>
      </div>
    </div>
  );
};
