import React from 'react';
import { X, ArrowUpCircle, Download, ExternalLink, Sparkles } from 'lucide-react';
import { UpdateCheckResult } from '../types';
import { storage } from '../utils/storage';

interface UpdateModalProps {
  open: boolean;
  updateInfo: UpdateCheckResult | null;
  onClose: () => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({ open, updateInfo, onClose }) => {
  if (!open || !updateInfo || !updateInfo.hasUpdate) return null;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 backdrop-blur-[3px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[480px] rounded-2xl border border-emerald-500/35 bg-[var(--bg-elevated)] shadow-2xl overflow-hidden animate-folio-fade-up"
      >
        <div className="px-5 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ArrowUpCircle size={22} className="shrink-0 animate-bounce" />
            <div>
              <div className="font-bold text-[15px]">새 버전 업데이트가 도착했습니다!</div>
              <div className="text-[12px] text-emerald-100">
                현재 v{updateInfo.currentVersion} → 최신 <strong>v{updateInfo.latestVersion}</strong>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/15 text-white"
            title="닫기"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4 text-[13px]">
          <div className="flex items-center gap-1.5 font-semibold text-[13.5px]">
            <Sparkles size={14} className="text-emerald-500" />
            <span>{updateInfo.releaseName || `Folio v${updateInfo.latestVersion}`}</span>
          </div>

          {updateInfo.releaseNotes && (
            <div className="max-h-48 overflow-y-auto p-3 rounded-xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] text-[12px] whitespace-pre-wrap leading-relaxed text-[var(--text-primary)]/90">
              {updateInfo.releaseNotes}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium"
            >
              나중에
            </button>
            <button
              type="button"
              onClick={() => storage.openExternal(updateInfo.releaseUrl)}
              className="px-3.5 py-2 rounded-lg border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 text-[12.5px] font-medium flex items-center gap-1.5"
            >
              GitHub 보기
              <ExternalLink size={13} />
            </button>
            <button
              type="button"
              onClick={() => {
                storage.openExternal(updateInfo.downloadUrl || updateInfo.releaseUrl);
                onClose();
              }}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold flex items-center gap-1.5 shadow-sm"
            >
              <Download size={14} />
              지금 다운로드
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
