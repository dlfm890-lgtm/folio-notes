import React, { useEffect, useState } from 'react';
import {
  Cloud,
  X,
  CheckCircle2,
  HardDrive,
  GitBranch,
  FolderOpen,
  RefreshCw,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { CloudStatus, PageDoc } from '../types';
import { storage } from '../utils/storage';

interface CloudSyncModalProps {
  open: boolean;
  onClose: () => void;
  onVaultSwitched: (data: {
    vaultPath: string;
    vaultName: string;
    cloudStatus: CloudStatus;
    pages: PageDoc[];
    folders?: string[];
  }) => void;
  onGitSynced: (pages: PageDoc[], message: string, folders?: string[]) => void;
  onChooseCustomFolder: () => void;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  open,
  onClose,
  onVaultSwitched,
  onGitSynced,
  onChooseCustomFolder,
}) => {
  const [status, setStatus] = useState<CloudStatus | null>(null);
  const [copyExisting, setCopyExisting] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [gitRemote, setGitRemote] = useState('');
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setMessage(null);
    storage.getCloudStatus().then((s) => {
      setStatus(s);
      setGitRemote(s.gitRemote || '');
    });
  }, [open]);

  if (!open) return null;

  const handleConnectDrive = async (label: string, targetPath: string) => {
    setBusyAction(label);
    setMessage(null);
    try {
      const res = await storage.connectCloudDrive(targetPath, copyExisting);
      setStatus(res.cloudStatus);
      onVaultSwitched(res);
      setMessage({ kind: 'ok', text: `${label} 동기화 보관함으로 전환되었습니다!` });
    } catch (err: any) {
      setMessage({ kind: 'err', text: err?.message || '동기화 전환 중 오류가 발생했습니다.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleGitSync = async () => {
    setBusyAction('git');
    setMessage(null);
    try {
      const res = await storage.syncGit(gitRemote);
      onGitSynced(res.pages, res.message, res.folders);
      const updated = await storage.getCloudStatus();
      setStatus(updated);
      setMessage({ kind: 'ok', text: res.message });
    } catch (err: any) {
      setMessage({ kind: 'err', text: err?.message || 'Git 동기화 실패' });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[580px] max-h-[88vh] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 font-semibold text-[15px]">
            <Cloud size={17} className="text-blue-500" />
            <span>클라우드 동기화 (Google Drive · iCloud · GitHub)</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-[13.5px]">
          {status && (
            <div className="p-3 rounded-xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11.5px] text-[var(--text-muted)]">현재 사용 중인 보관함</div>
                <div className="font-mono text-[12px] truncate mt-0.5">{status.currentVaultPath}</div>
              </div>
              <button
                type="button"
                onClick={() => storage.openInFinder()}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] text-[12px] flex items-center gap-1 shrink-0"
              >
                <FolderOpen size={13} />
                Finder
              </button>
            </div>
          )}

          {message && (
            <div
              className={`px-3.5 py-2.5 rounded-xl text-[12.5px] flex items-start gap-2 ${
                message.kind === 'ok'
                  ? 'bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-300'
              }`}
            >
              {message.kind === 'ok' ? (
                <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
              ) : (
                <AlertCircle size={15} className="mt-0.5 shrink-0" />
              )}
              <span>{message.text}</span>
            </div>
          )}

          <label className="flex items-center gap-2 text-[12.5px] text-[var(--text-muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={copyExisting}
              onChange={(e) => setCopyExisting(e.target.checked)}
              className="rounded accent-blue-500 w-4 h-4"
            />
            <span>드라이브 전환 시 현재 노트(.md)와 이미지(_assets)를 자동으로 복사·병합</span>
          </label>

          {/* 1. Google Drive */}
          <section className="space-y-2">
            <h3 className="font-semibold text-[13.5px] flex items-center gap-2">
              <span>🟢 Google Drive 동기화</span>
              {status?.activeProvider === 'google' && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  연결됨
                </span>
              )}
            </h3>

            {status?.googleDrives && status.googleDrives.length > 0 ? (
              <div className="space-y-2">
                {status.googleDrives.map((gd) => {
                  const isCurrent = status.currentVaultPath === gd.vaultTargetPath;
                  return (
                    <div
                      key={gd.account}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                        isCurrent
                          ? 'border-emerald-500 bg-emerald-500/5'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[13px] truncate">{gd.account}</div>
                        <div className="text-[11.5px] text-[var(--text-muted)] truncate">
                          내 드라이브/FolioVault · 실시간 양방향 동기화
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isCurrent || Boolean(busyAction)}
                        onClick={() => handleConnectDrive(`Google Drive (${gd.account})`, gd.vaultTargetPath)}
                        className={`px-3 py-1.5 rounded-lg text-[12px] font-medium shrink-0 ${
                          isCurrent
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 cursor-default'
                            : 'bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50'
                        }`}
                      >
                        {busyAction?.startsWith('Google Drive') ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : isCurrent ? (
                          '사용 중'
                        ) : (
                          '이 드라이브로 연결'
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-3 rounded-xl border border-dashed border-[var(--border-subtle)] text-[12.5px] text-[var(--text-muted)]">
                Mac에 Google Drive 데스크톱 앱 폴더가 감지되지 않았습니다. Google Drive 앱을 설치하거나 아래에서 직접 폴더를 선택해 주세요.
              </div>
            )}
          </section>

          {/* 2. iCloud Drive */}
          <section className="space-y-2">
            <h3 className="font-semibold text-[13.5px] flex items-center gap-2">
              <span>☁️ iCloud Drive 동기화</span>
              {status?.activeProvider === 'icloud' && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400">
                  연결됨
                </span>
              )}
            </h3>

            {status?.icloud ? (
              <div
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                  status.currentVaultPath === status.icloud.vaultTargetPath
                    ? 'border-blue-500 bg-blue-500/5'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-medium text-[13px]">Apple iCloud Drive</div>
                  <div className="text-[11.5px] text-[var(--text-muted)] truncate">
                    iCloud Drive/FolioVault · Mac · iPhone · iPad 자동 동기화
                  </div>
                </div>
                <button
                  type="button"
                  disabled={status.currentVaultPath === status.icloud.vaultTargetPath || Boolean(busyAction)}
                  onClick={() => handleConnectDrive('iCloud Drive', status.icloud!.vaultTargetPath)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-medium shrink-0 ${
                    status.currentVaultPath === status.icloud.vaultTargetPath
                      ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 cursor-default'
                      : 'bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50'
                  }`}
                >
                  {busyAction === 'iCloud Drive' ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : status.currentVaultPath === status.icloud.vaultTargetPath ? (
                    '사용 중'
                  ) : (
                    'iCloud로 연결'
                  )}
                </button>
              </div>
            ) : (
              <div className="p-3 rounded-xl border border-dashed border-[var(--border-subtle)] text-[12.5px] text-[var(--text-muted)]">
                iCloud Drive가 활성화되어 있지 않습니다.
              </div>
            )}
          </section>

          {/* 3. Local Folder */}
          <section className="space-y-2">
            <h3 className="font-semibold text-[13.5px] flex items-center gap-2">
              <HardDrive size={14} />
              <span>로컬 폴더 / 사용자 지정</span>
            </h3>
            <div className="flex items-center gap-2">
              {status && status.currentVaultPath !== status.localDefault && (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => handleConnectDrive('로컬 기본 보관함', status.localDefault)}
                  className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[12.5px]"
                >
                  기본 로컬 폴더(~/Documents/FolioVault)로 복귀
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onChooseCustomFolder();
                }}
                className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[12.5px]"
              >
                직접 폴더 선택...
              </button>
            </div>
          </section>

          <hr className="border-[var(--border-subtle)]" />

          {/* 4. GitHub / Git Sync */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-[13.5px] flex items-center gap-1.5">
                <GitBranch size={15} className="text-purple-500" />
                <span>Git / GitHub 백업 · 버전 동기화</span>
              </h3>
              {status?.lastGitSyncAt && (
                <span className="text-[11px] text-[var(--text-muted)]">
                  최근 동기화: {new Date(status.lastGitSyncAt).toLocaleString('ko-KR')}
                </span>
              )}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={gitRemote}
                onChange={(e) => setGitRemote(e.target.value)}
                placeholder="GitHub 저장소 URL (예: https://github.com/user/my-notes.git · 비워두면 로컬 커밋만)"
                className="flex-1 px-3 py-2 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 text-[12px] font-mono"
              />
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={handleGitSync}
                className="px-3.5 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[12.5px] font-medium flex items-center gap-1.5 shrink-0 disabled:opacity-50"
              >
                {busyAction === 'git' ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <RefreshCw size={13} />
                )}
                지금 동기화
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
