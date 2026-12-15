import React, { useEffect, useState } from 'react';
import { History, X, RotateCcw, Save } from 'lucide-react';
import { HistorySnapshot, PageDoc } from '../types';
import { storage } from '../utils/storage';

interface HistoryModalProps {
  open: boolean;
  page: PageDoc | null;
  onClose: () => void;
  onRestoreContent: (markdown: string) => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  open,
  page,
  onClose,
  onRestoreContent,
}) => {
  const [snapshots, setSnapshots] = useState<HistorySnapshot[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = async () => {
    if (!page) return;
    const list = await storage.listHistory(page.id);
    setSnapshots(list);
    if (list.length > 0) setSelectedId(list[0].id);
  };

  useEffect(() => {
    if (open && page) {
      load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, page?.id]);

  if (!open || !page) return null;

  const selected = snapshots.find((s) => s.id === selectedId) || null;

  const stripLeadingTitle = (raw: string) => {
    return raw.replace(/^#\s+[^\n]*\n\n?/, '');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[780px] h-[72vh] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 font-semibold text-[14.5px]">
            <History size={16} className="text-blue-500" />
            <span>버전 히스토리 — {page.title || '제목 없음'}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                await storage.saveHistoryNow(page);
                await load();
              }}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
            >
              <Save size={13} />
              현재 스냅샷 저장
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex-1 flex min-h-0">
          {/* Left Snapshot List */}
          <div className="w-60 border-r border-[var(--border-subtle)] overflow-y-auto p-2 space-y-1 bg-[var(--bg-sidebar)]/50">
            {snapshots.length === 0 ? (
              <div className="py-10 px-3 text-center text-[12.5px] text-[var(--text-muted)]">
                저장된 스냅샷이 아직 없습니다. 페이지를 편집하거나 상단의 &quot;현재 스냅샷 저장&quot;을 눌러보세요.
              </div>
            ) : (
              snapshots.map((snap) => (
                <button
                  key={snap.id}
                  type="button"
                  onClick={() => setSelectedId(snap.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-[12.5px] transition-colors ${
                    snap.id === selectedId
                      ? 'bg-[var(--bg-active)] font-medium'
                      : 'hover:bg-[var(--bg-hover)] text-[var(--text-muted)]'
                  }`}
                >
                  <div>{new Date(snap.createdAt).toLocaleString('ko-KR')}</div>
                  <div className="text-[11px] opacity-70 truncate mt-0.5">
                    {snap.size.toLocaleString()} bytes
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Right Preview */}
          <div className="flex-1 flex flex-col min-w-0">
            <div className="flex-1 overflow-y-auto p-5">
              {selected ? (
                <pre className="whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed text-[var(--text-primary)]">
                  {selected.content}
                </pre>
              ) : (
                <div className="h-full flex items-center justify-center text-[13px] text-[var(--text-muted)]">
                  왼쪽에서 버전을 선택하세요.
                </div>
              )}
            </div>

            {selected && (
              <div className="px-5 py-3 border-t border-[var(--border-subtle)] flex items-center justify-end gap-2 bg-[var(--bg-sidebar)]/40">
                <button
                  type="button"
                  onClick={() => {
                    onRestoreContent(stripLeadingTitle(selected.content));
                    onClose();
                  }}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-medium"
                >
                  <RotateCcw size={14} />
                  이 버전으로 복원
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
