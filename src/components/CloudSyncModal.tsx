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
  Download,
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

  const handleConnectDrive = async (label: string, targetPath: string, hasExistingNotes = false) => {
    setBusyAction(label);
    setMessage(null);
    try {
      // If cloud already has notes from another computer, load without overwriting
      const shouldCopy = hasExistingNotes ? false : copyExisting;
      const res = await storage.connectCloudDrive(targetPath, shouldCopy);
      setStatus(res.cloudStatus);
      onVaultSwitched(res);
      setMessage({
        kind: 'ok',
        text:
          res.loadedExistingCount && res.loadedExistingCount > 0
            ? `${label}에서 기존 노트 ${res.loadedExistingCount}개를 불러왔습니다!`
            : `${label} 동기화 보관함으로 전환되었습니다!`,
      });
    } catch (err: any) {
      setMessage({ kind: 'err', text: err?.message || '동기화 전환 중 오류가 발생했습니다.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleReloadVault = async () => {
    setBusyAction('reload');
    setMessage(null);
    try {
      const res = await storage.reloadVault();
      setStatus(res.cloudStatus);
      onGitSynced(res.pages, '클라우드 보관함의 최신 노트를 다시 불러왔습니다.', res.folders);
      setMessage({
        kind: 'ok',
        text: `보관함 새로고침 완료 (노트 ${res.pages.filter((p) => !p.isTrashed).length}개, 폴더 ${res.folders.length}개)`,
      });
    } catch (err: any) {
      setMessage({ kind: 'err', text: err?.message || '보관함 새로고침 실패' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleGitSync = async (mode: 'sync' | 'pull' = 'sync') => {
    if (mode === 'pull' && !gitRemote.trim()) {
      setMessage({ kind: 'err', text: '불러올 GitHub 저장소 URL을 먼저 입력해 주세요.' });
      return;
    }
    setBusyAction(mode === 'pull' ? 'git-pull' : 'git');
    setMessage(null);
    try {
      const res = await storage.syncGit(gitRemote, mode);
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
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={handleReloadVault}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] text-[12px] flex items-center gap-1"
                  title="클라우드 폴더에서 최신 노트를 다시 읽어옵니다"
                >
                  <RefreshCw size={13} className={busyAction === 'reload' ? 'animate-spin' : ''} />
                  다시 불러오기
                </button>
                <button
                  type="button"
                  onClick={() => storage.openInFinder()}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] text-[12px] flex items-center gap-1"
                >
                  <FolderOpen size={13} />
                  {window.folio?.platform === 'win32' ? '탐색기' : 'Finder'}
                </button>
              </div>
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
                  const existingCount = gd.existingNoteCount || 0;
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
                        <div className="font-medium text-[13px] truncate flex items-center gap-2">
                          <span className="truncate">{gd.account}</span>
                          {existingCount > 0 && !isCurrent && (
                            <span className="text-[10.5px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                              기존 노트 {existingCount}개 발견
                            </span>
                          )}
                        </div>
                        <div className="text-[11.5px] text-[var(--text-muted)] truncate">
                          내 드라이브/FolioVault · 실시간 양방향 동기화
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isCurrent || Boolean(busyAction)}
                        onClick={() =>
                          handleConnectDrive(
                            `Google Drive (${gd.account})`,
                            gd.vaultTargetPath,
                            existingCount > 0
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg text-[12px] font-medium shrink-0 ${
                          isCurrent
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 cursor-default'
                            : existingCount > 0
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50'
                            : 'bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50'
                        }`}
                      >
                        {busyAction?.startsWith('Google Drive') ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : isCurrent ? (
                          '사용 중'
                        ) : existingCount > 0 ? (
                          '클라우드에서 불러오기'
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
                이 컴퓨터에 Google Drive 데스크톱 앱 폴더가 감지되지 않았습니다. Google Drive 앱을 설치하거나 아래 <strong>직접 폴더 선택...</strong>으로 동기화 폴더를 지정해 주세요.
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
                  <div className="font-medium text-[13px] flex items-center gap-2">
                    <span>Apple iCloud Drive</span>
                    {(status.icloud.existingNoteCount || 0) > 0 &&
                      status.currentVaultPath !== status.icloud.vaultTargetPath && (
                        <span className="text-[10.5px] px-1.5 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400">
                          기존 노트 {status.icloud.existingNoteCount}개 발견
                        </span>
                      )}
                  </div>
                  <div className="text-[11.5px] text-[var(--text-muted)] truncate">
                    iCloud Drive/FolioVault · Mac · Windows · iPhone 자동 동기화
                  </div>
                </div>
                <button
                  type="button"
                  disabled={status.currentVaultPath === status.icloud.vaultTargetPath || Boolean(busyAction)}
                  onClick={() =>
                    handleConnectDrive(
                      'iCloud Drive',
                      status.icloud!.vaultTargetPath,
                      (status.icloud!.existingNoteCount || 0) > 0
                    )
                  }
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
                  ) : (status.icloud.existingNoteCount || 0) > 0 ? (
                    'iCloud에서 불러오기'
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

          {/* 2.5 OneDrive (Windows & macOS) */}
          {status?.onedrive && (
            <section className="space-y-2">
              <h3 className="font-semibold text-[13.5px] flex items-center gap-2">
                <span>🔷 Microsoft OneDrive 동기화</span>
                {status.activeProvider === 'onedrive' && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400">
                    연결됨
                  </span>
                )}
              </h3>
              <div
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                  status.currentVaultPath === status.onedrive.vaultTargetPath
                    ? 'border-sky-500 bg-sky-500/5'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-medium text-[13px] flex items-center gap-2">
                    <span>OneDrive</span>
                    {(status.onedrive.existingNoteCount || 0) > 0 &&
                      status.currentVaultPath !== status.onedrive.vaultTargetPath && (
                        <span className="text-[10.5px] px-1.5 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400">
                          기존 노트 {status.onedrive.existingNoteCount}개 발견
                        </span>
                      )}
                  </div>
                  <div className="text-[11.5px] text-[var(--text-muted)] truncate">
                    OneDrive/FolioVault · Windows · Mac 자동 동기화
                  </div>
                </div>
                <button
                  type="button"
                  disabled={status.currentVaultPath === status.onedrive.vaultTargetPath || Boolean(busyAction)}
                  onClick={() =>
                    handleConnectDrive(
                      'OneDrive',
                      status.onedrive!.vaultTargetPath,
                      (status.onedrive!.existingNoteCount || 0) > 0
                    )
                  }
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-medium shrink-0 ${
                    status.currentVaultPath === status.onedrive.vaultTargetPath
                      ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400 cursor-default'
                      : 'bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-50'
                  }`}
                >
                  {busyAction === 'OneDrive' ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : status.currentVaultPath === status.onedrive.vaultTargetPath ? (
                    '사용 중'
                  ) : (status.onedrive.existingNoteCount || 0) > 0 ? (
                    'OneDrive에서 불러오기'
                  ) : (
                    'OneDrive로 연결'
                  )}
                </button>
              </div>
            </section>
          )}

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

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={gitRemote}
                onChange={(e) => setGitRemote(e.target.value)}
                placeholder="GitHub 저장소 URL (예: https://github.com/user/my-notes.git)"
                className="flex-1 min-w-[220px] px-3 py-2 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 text-[12px] font-mono"
              />
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => handleGitSync('pull')}
                className="px-3 py-2 rounded-lg border border-purple-500/40 text-purple-600 dark:text-purple-400 hover:bg-purple-500/10 text-[12px] font-medium flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                title="다른 컴퓨터에 올려둔 GitHub 노트를 이 컴퓨터로 바로 불러옵니다"
              >
                {busyAction === 'git-pull' ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Download size={13} />
                )}
                GitHub에서 불러오기
              </button>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => handleGitSync('sync')}
                className="px-3.5 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[12.5px] font-medium flex items-center gap-1.5 shrink-0 disabled:opacity-50"
              >
                {busyAction === 'git' ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <RefreshCw size={13} />
                )}
                양방향 동기화
              </button>
            </div>
            <p className="text-[11.5px] text-[var(--text-muted)]">
              ※ 새 컴퓨터에서 기존 노트를 가져올 때는 GitHub 저장소 URL을 입력하고 <strong>GitHub에서 불러오기</strong>를 누르면 모든 폴더와 노트가 즉시 복원됩니다.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
