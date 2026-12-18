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
  FolderEdit,
} from 'lucide-react';
import { CloudStatus, PageDoc } from '../types';
import { storage } from '../utils/storage';
import { isWindowsPlatform } from '../utils/platform';

interface CloudSyncModalProps {
  beforeSync: () => Promise<void>;
  open: boolean;
  onClose: () => void;
  onVaultSwitched: (data: {
    vaultPath: string;
    vaultName: string;
    cloudStatus: CloudStatus;
    pages: PageDoc[];
    folders?: string[];
  }) => void;
  onGitSynced: (pages: PageDoc[], message: string, folders?: string[], status?: 'complete' | 'partial' | 'pull' | 'local') => void;
  onChooseCustomFolder: () => void;
}

interface UnifiedDriveItem {
  id: string;
  badge: string;
  label: string;
  providerKey: 'icloud' | 'google' | 'onedrive';
  targetPath: string;
  existingNoteCount: number;
  pendingCloudCount: number;
  accent: string;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  open,
  onClose,
  beforeSync,
  onVaultSwitched,
  onGitSynced,
  onChooseCustomFolder,
}) => {
  const [status, setStatus] = useState<CloudStatus | null>(null);
  const [folderNameInput, setFolderNameInput] = useState('FolioVault');
  const [copyExisting, setCopyExisting] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [gitRemote, setGitRemote] = useState('');
  const [message, setMessage] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setMessage(null);
    storage.getCloudStatus().then((s) => {
      setStatus(s);
      setGitRemote(s.gitRemote || '');
      setFolderNameInput(s.vaultFolderName || 'FolioVault');
    });
  }, [open]);

  if (!open) return null;

  const isWin = isWindowsPlatform();

  const handleApplyFolderName = async () => {
    const clean = folderNameInput.trim() || 'FolioVault';
    setBusyAction('folderName');
    try {
      const updated = await storage.setCloudFolderName(clean);
      setStatus(updated);
      setFolderNameInput(updated.vaultFolderName || clean);
      setMessage({
        kind: 'ok',
        text: `공통 클라우드 폴더 이름이 "${updated.vaultFolderName || clean}"(으)로 통일되었습니다. 아래에서 원하는 클라우드를 연결해 주세요.`,
      });
    } catch (err: any) {
      setMessage({ kind: 'err', text: err?.message || '폴더 이름 변경 실패' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleConnectDrive = async (
    label: string,
    targetPath: string,
    hasExistingNotes = false
  ) => {
    setBusyAction(label);
    setMessage(null);
    try {
      const shouldCopy = hasExistingNotes ? false : copyExisting;
      await beforeSync();
      const res = await storage.connectCloudDrive(targetPath, shouldCopy);
      setStatus(res.cloudStatus);
      onVaultSwitched(res);
      setMessage({
        kind: 'ok',
        text:
          res.loadedExistingCount && res.loadedExistingCount > 0
            ? `${label}에서 기존 노트 ${res.loadedExistingCount}개를 불러왔습니다!`
            : `${label} 동기화 폴더로 연결되었습니다!`,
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
      await beforeSync();
      const res = await storage.reloadVault();
      setStatus(res.cloudStatus);
      onGitSynced(res.pages, '클라우드 보관함의 최신 노트를 다시 불러왔습니다.', res.folders);
      const pending = res.cloudStatus.pendingCloudCount || 0;
      setMessage({
        kind: 'ok',
        text:
          pending > 0
            ? `새로고침 완료 (노트 ${res.pages.filter((p) => !p.isTrashed).length}개 · iCloud 다운로드 대기 ${pending}개 — 잠시 후 다시 불러오기를 눌러주세요)`
            : `보관함 새로고침 완료 (노트 ${res.pages.filter((p) => !p.isTrashed).length}개, 폴더 ${res.folders.length}개)`,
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
      await beforeSync();
      const res = await storage.syncGit(gitRemote, mode);
      onGitSynced(res.pages, res.message, res.folders, res.status);
      const updated = await storage.getCloudStatus();
      setStatus(updated);
      setMessage({ kind: res.status === 'partial' || res.status === 'local' ? 'warn' : 'ok', text: res.message });
    } catch (err: any) {
      setMessage({
        kind: 'err',
        text:
          String(err?.message || '')
            .replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/i, '')
            .trim() || 'Git 동기화 실패',
      });
    } finally {
      setBusyAction(null);
    }
  };

  // Build unified cloud drive list (iCloud + Google Drive + OneDrive)
  const unifiedDrives: UnifiedDriveItem[] = [];
  if (status?.icloud) {
    unifiedDrives.push({
      id: 'icloud',
      badge: '☁️',
      label: 'Apple iCloud Drive',
      providerKey: 'icloud',
      targetPath: status.icloud.vaultTargetPath,
      existingNoteCount: status.icloud.existingNoteCount || 0,
      pendingCloudCount: status.icloud.pendingCloudCount || 0,
      accent: 'blue',
    });
  }
  if (status?.googleDrives) {
    for (const gd of status.googleDrives) {
      unifiedDrives.push({
        id: `gdrive-${gd.account}`,
        badge: '🟢',
        label: `Google Drive (${gd.account})`,
        providerKey: 'google',
        targetPath: gd.vaultTargetPath,
        existingNoteCount: gd.existingNoteCount || 0,
        pendingCloudCount: gd.pendingCloudCount || 0,
        accent: 'emerald',
      });
    }
  }
  if (status?.onedrive) {
    unifiedDrives.push({
      id: 'onedrive',
      badge: '🔷',
      label: 'Microsoft OneDrive',
      providerKey: 'onedrive',
      targetPath: status.onedrive.vaultTargetPath,
      existingNoteCount: status.onedrive.existingNoteCount || 0,
      pendingCloudCount: status.onedrive.pendingCloudCount || 0,
      accent: 'sky',
    });
  }

  return (
    <div
      className="fixed inset-0 z-[9995] flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[620px] max-h-[88vh] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 font-semibold text-[15px]">
            <Cloud size={17} className="text-blue-500" />
            <span>통합 클라우드 동기화 (iCloud · Google Drive · OneDrive · GitHub)</span>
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
          {/* Active Vault Bar */}
          {status && (
            <div className="p-3 rounded-xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11.5px] text-[var(--text-muted)] flex items-center gap-2">
                  <span>현재 연결된 보관함</span>
                  <span className="px-1.5 py-0.5 rounded bg-[var(--bg-active)] text-[10.5px] font-medium">
                    {status.activeProvider === 'google'
                      ? 'Google Drive'
                      : status.activeProvider === 'icloud'
                      ? 'iCloud Drive'
                      : status.activeProvider === 'onedrive'
                      ? 'OneDrive'
                      : '로컬'}
                  </span>
                </div>
                <div className="font-mono text-[11.5px] truncate mt-0.5" title={status.currentVaultPath}>
                  {status.currentVaultPath}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={handleReloadVault}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] text-[12px] flex items-center gap-1"
                  title="클라우드 폴더에서 최신 노트와 iCloud 대기 파일을 다시 불러옵니다"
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
                  {isWin ? '탐색기' : 'Finder'}
                </button>
              </div>
            </div>
          )}

          {message && (
            <div
              className={`px-3.5 py-2.5 rounded-xl text-[12.5px] flex items-start gap-2 ${
                message.kind === 'ok'
                  ? 'bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                  : message.kind === 'warn'
                  ? 'bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300'
                  : 'bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-300'
              }`}
            >
              {message.kind === 'ok' ? (
                <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
              ) : (
                <AlertCircle size={15} className="mt-0.5 shrink-0" />
              )}
              <span role="status" className="min-w-0 max-h-40 overflow-auto whitespace-pre-line break-words">{message.text}</span>
            </div>
          )}

          {/* Unified Shared Folder Name (Mac <-> Windows Path Unification) */}
          <section className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-[13px] flex items-center gap-1.5">
                <FolderEdit size={14} className="text-blue-500" />
                <span>Mac · Windows 공통 클라우드 폴더 이름</span>
              </div>
              <span className="text-[11px] text-[var(--text-muted)]">
                두 컴퓨터가 같은 폴더명을 바라보도록 통일
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={folderNameInput}
                onChange={(e) => setFolderNameInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleApplyFolderName()}
                placeholder="예: FolioVault"
                className="flex-1 px-3 py-1.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 text-[12.5px] font-mono"
              />
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={handleApplyFolderName}
                className="px-3 py-1.5 rounded-lg bg-[var(--bg-active)] hover:bg-[var(--bg-hover)] text-[12px] font-medium shrink-0"
              >
                폴더명 적용
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onChooseCustomFolder();
                }}
                className="px-3 py-1.5 rounded-lg border border-blue-500/40 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 text-[12px] font-medium shrink-0"
                title="iCloud / Google Drive / OneDrive 내 원하는 폴더를 직접 지정합니다"
              >
                폴더 직접 지정...
              </button>
            </div>
            <label className="flex items-center gap-2 text-[12px] text-[var(--text-muted)] cursor-pointer pt-0.5">
              <input
                type="checkbox"
                checked={copyExisting}
                onChange={(e) => setCopyExisting(e.target.checked)}
                className="rounded accent-blue-500 w-3.5 h-3.5"
              />
              <span>빈 클라우드 폴더에 처음 연결할 때 현재 로컬 노트를 자동 복사 (기존 노트가 있으면 덮어쓰지 않고 불러오기)</span>
            </label>
          </section>

          {/* Unified Cloud Drives List */}
          <section className="space-y-2">
            <h3 className="font-semibold text-[13.5px]">감지된 클라우드 드라이브 (원클릭 통합 연결)</h3>

            {unifiedDrives.length > 0 ? (
              <div className="space-y-2">
                {unifiedDrives.map((drive) => {
                  const isCurrent =
                    status &&
                    status.currentVaultPath.replace(/\\/g, '/').toLowerCase() ===
                      drive.targetPath.replace(/\\/g, '/').toLowerCase();
                  const hasExisting = drive.existingNoteCount > 0 || drive.pendingCloudCount > 0;
                  return (
                    <div
                      key={drive.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                        isCurrent
                          ? 'border-emerald-500 bg-emerald-500/5'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-[13px] flex items-center gap-2 flex-wrap">
                          <span>
                            {drive.badge} {drive.label}
                          </span>
                          {drive.existingNoteCount > 0 && (
                            <span className="text-[10.5px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                              노트 {drive.existingNoteCount}개
                            </span>
                          )}
                          {drive.pendingCloudCount > 0 && (
                            <span className="text-[10.5px] px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                              iCloud 대기 {drive.pendingCloudCount}개
                            </span>
                          )}
                        </div>
                        <div
                          className="text-[11px] font-mono text-[var(--text-muted)] truncate mt-0.5"
                          title={drive.targetPath}
                        >
                          {drive.targetPath}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(isCurrent) || Boolean(busyAction)}
                        onClick={() =>
                          handleConnectDrive(drive.label, drive.targetPath, hasExisting)
                        }
                        className={`px-3 py-1.5 rounded-lg text-[12px] font-medium shrink-0 ${
                          isCurrent
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 cursor-default'
                            : hasExisting
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50'
                            : 'bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50'
                        }`}
                      >
                        {busyAction === drive.label ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : isCurrent ? (
                          '사용 중'
                        ) : hasExisting ? (
                          '클라우드에서 불러오기'
                        ) : (
                          '이 클라우드로 연결'
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-3.5 rounded-xl border border-dashed border-[var(--border-subtle)] text-[12.5px] text-[var(--text-muted)] space-y-1">
                <div>자동 감지된 클라우드 드라이브(iCloud · Google Drive · OneDrive)가 없습니다.</div>
                <div>
                  위 <strong>폴더 직접 지정...</strong> 버튼을 눌러 클라우드 동기화 폴더를 직접 선택해 주세요.
                </div>
              </div>
            )}

            {status && status.currentVaultPath !== status.localDefault && (
              <div className="pt-1">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => handleConnectDrive('로컬 기본 보관함', status.localDefault, false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[12px] text-[var(--text-muted)]"
                >
                  <HardDrive size={13} />
                  기본 로컬 폴더로 복귀 ({status.localDefault})
                </button>
              </div>
            )}
          </section>

          <hr className="border-[var(--border-subtle)]" />

          {/* GitHub / Git Sync */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-[13.5px] flex items-center gap-1.5">
                <GitBranch size={15} className="text-purple-500" />
                <span>Git / GitHub 백업 · 버전 동기화</span>
              </h3>
              {status?.lastGitSyncAt && (
                <span className="text-[11px] text-[var(--text-muted)]">
                  최근 전체 업로드: {new Date(status.lastGitSyncAt).toLocaleString('ko-KR')}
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
              ※ iCloud / Google Drive 동기화가 OS별 경로·다운로드 지연으로 느릴 경우, GitHub 비공개 저장소를 연결하면 Mac ↔ Windows 간 모든 폴더와 노트를 가장 확실하게 동기화할 수 있습니다.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
