import React, { useEffect, useMemo, useState } from 'react';
import {
  History,
  X,
  RotateCcw,
  Save,
  GitBranch,
  GitCommit,
  FilePlus2,
  Loader2,
} from 'lucide-react';
import { GitCommitItem, GitHistoryResult, HistorySnapshot, PageDoc } from '../types';
import { storage } from '../utils/storage';

interface HistoryModalProps {
  open: boolean;
  page: PageDoc | null;
  onClose: () => void;
  onRestoreContent: (markdown: string) => void;
  onExtractAsNewNote?: (title: string, markdown: string) => void;
}

const LANE_COLORS = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4'];

interface GraphRow {
  commit: GitCommitItem;
  lane: number;
  color: string;
  activeLanes: number[];
  parentLanes: number[];
}

/**
 * Compute lightweight visual Git branch/commit lanes (like VS Code Git Graph).
 */
function computeGitGraph(commits: GitCommitItem[]): { rows: GraphRow[]; maxLanes: number } {
  const lanes: Array<string | null> = [];
  const rows: GraphRow[] = [];
  let maxLanes = 1;

  for (const commit of commits) {
    let lane = lanes.indexOf(commit.hash);
    if (lane === -1) {
      lane = lanes.indexOf(null);
      if (lane === -1) {
        lane = lanes.length;
        lanes.push(commit.hash);
      } else {
        lanes[lane] = commit.hash;
      }
    }

    const activeLanes = lanes
      .map((h, idx) => (h !== null ? idx : -1))
      .filter((idx) => idx >= 0);

    // Clear current commit from lane and place parents
    lanes[lane] = null;
    const parentLanes: number[] = [];
    commit.parents.forEach((pHash, pIdx) => {
      const existing = lanes.indexOf(pHash);
      if (existing !== -1) {
        parentLanes.push(existing);
      } else if (pIdx === 0) {
        lanes[lane] = pHash;
        parentLanes.push(lane);
      } else {
        let free = lanes.indexOf(null);
        if (free === -1) {
          free = lanes.length;
          lanes.push(pHash);
        } else {
          lanes[free] = pHash;
        }
        parentLanes.push(free);
      }
    });

    maxLanes = Math.max(maxLanes, lanes.length, lane + 1);
    rows.push({
      commit,
      lane,
      color: LANE_COLORS[lane % LANE_COLORS.length],
      activeLanes,
      parentLanes,
    });
  }

  return { rows, maxLanes: Math.min(maxLanes, 5) };
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  open,
  page,
  onClose,
  onRestoreContent,
  onExtractAsNewNote,
}) => {
  const [tab, setTab] = useState<'local' | 'git'>('local');
  const [snapshots, setSnapshots] = useState<HistorySnapshot[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [gitHistory, setGitHistory] = useState<GitHistoryResult | null>(null);
  const [gitLoading, setGitLoading] = useState(false);
  const [selectedCommitHash, setSelectedCommitHash] = useState<string | null>(null);
  const [commitPreview, setCommitPreview] = useState<{
    commitHash: string;
    title: string;
    content: string;
  } | null>(null);
  const [commitPreviewLoading, setCommitPreviewLoading] = useState(false);

  const loadLocal = async () => {
    if (!page) return;
    const list = await storage.listHistory(page.id);
    setSnapshots(list);
    if (list.length > 0) setSelectedId(list[0].id);
  };

  const loadGit = async () => {
    if (!page) return;
    setGitLoading(true);
    try {
      const res = await storage.listGitHistory(page.id);
      setGitHistory(res);
      if (res.commits.length > 0) {
        const firstHash = res.commits[0].hash;
        setSelectedCommitHash(firstHash);
      } else {
        setSelectedCommitHash(null);
        setCommitPreview(null);
      }
    } finally {
      setGitLoading(false);
    }
  };

  useEffect(() => {
    if (open && page) {
      loadLocal();
      loadGit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, page?.id]);

  useEffect(() => {
    if (!open || !page || !selectedCommitHash || tab !== 'git') return;
    let active = true;
    setCommitPreviewLoading(true);
    storage
      .readGitCommit(page.id, selectedCommitHash)
      .then((res) => {
        if (active) setCommitPreview({ commitHash: res.commitHash, title: res.title, content: res.content });
      })
      .catch(() => {
        if (active) setCommitPreview(null);
      })
      .finally(() => {
        if (active) setCommitPreviewLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, page?.id, selectedCommitHash, tab]);

  const gitGraph = useMemo(
    () => computeGitGraph(gitHistory?.commits || []),
    [gitHistory?.commits]
  );

  if (!open || !page) return null;

  const selectedSnap = snapshots.find((s) => s.id === selectedId) || null;
  const selectedCommit =
    (gitHistory?.commits || []).find((c) => c.hash === selectedCommitHash) || null;

  const stripLeadingTitle = (raw: string) => raw.replace(/^#\s+[^\n]*\n\n?/, '');

  const ROW_H = 56;
  const LANE_W = 16;
  const graphW = Math.max(28, gitGraph.maxLanes * LANE_W + 12);

  return (
    <div
      className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/50 backdrop-blur-[3px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-folio-pop w-full max-w-[920px] h-[78vh] max-h-[740px] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-subtle)] shrink-0">
          <div className="flex items-center gap-2 font-semibold text-[14.5px] min-w-0">
            <History size={16} className="text-blue-500 shrink-0" />
            <span className="truncate">버전 히스토리 — {page.title || '제목 없음'}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Local vs Git Tree Switcher */}
            <div className="flex items-center p-0.5 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] text-[12px]">
              <button
                type="button"
                onClick={() => setTab('local')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-all ${
                  tab === 'local'
                    ? 'bg-[var(--bg-primary)] text-[var(--text-primary)] font-semibold shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <History size={12} />
                로컬 스냅샷 ({snapshots.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('git')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-all ${
                  tab === 'git'
                    ? 'bg-[var(--bg-primary)] text-[var(--text-primary)] font-semibold shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <GitBranch size={12} className="text-emerald-500" />
                Git 커밋 트리 ({gitHistory?.commits.length || 0})
              </button>
            </div>

            {tab === 'local' && (
              <button
                type="button"
                onClick={async () => {
                  await storage.saveHistoryNow(page);
                  await loadLocal();
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
              >
                <Save size={13} />
                스냅샷 저장
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        {tab === 'local' ? (
          <div className="flex-1 flex min-h-0">
            <div className="w-64 border-r border-[var(--border-subtle)] overflow-y-auto p-2 space-y-1 bg-[var(--bg-sidebar)]/50">
              {snapshots.length === 0 ? (
                <div className="py-10 px-3 text-center text-[12.5px] text-[var(--text-muted)]">
                  저장된 스냅샷이 아직 없습니다. 상단의 &quot;스냅샷 저장&quot;을 눌러보세요.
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

            <div className="flex-1 flex flex-col min-w-0">
              <div className="flex-1 overflow-y-auto p-5">
                {selectedSnap ? (
                  <pre className="whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed text-[var(--text-primary)]">
                    {selectedSnap.content}
                  </pre>
                ) : (
                  <div className="h-full flex items-center justify-center text-[13px] text-[var(--text-muted)]">
                    왼쪽에서 스냅샷을 선택하세요.
                  </div>
                )}
              </div>

              {selectedSnap && (
                <div className="px-5 py-3 border-t border-[var(--border-subtle)] flex items-center justify-end gap-2 bg-[var(--bg-sidebar)]/40">
                  <button
                    type="button"
                    onClick={() => {
                      onRestoreContent(stripLeadingTitle(selectedSnap.content));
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
        ) : (
          /* ================= VISUAL GIT BRANCH / COMMIT TREE ================= */
          <div className="flex-1 flex min-h-0">
            {/* Left: Visual Git Commit Graph */}
            <div className="w-[340px] border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/45 flex flex-col min-h-0 shrink-0">
              {gitHistory?.isGitRepo && (
                <div className="px-3.5 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between text-[11.5px] text-[var(--text-muted)] shrink-0">
                  <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                    <GitBranch size={12} className="text-emerald-500" />
                    {gitHistory.currentBranch || 'HEAD'}
                  </span>
                  <span>브랜치 {gitHistory.branches.length}개</span>
                </div>
              )}

              <div className="flex-1 overflow-y-auto">
                {gitLoading ? (
                  <div className="py-12 flex items-center justify-center gap-2 text-[12.5px] text-[var(--text-muted)]">
                    <Loader2 size={15} className="animate-spin" />
                    Git 커밋 이력 불러오는 중...
                  </div>
                ) : !gitHistory?.isGitRepo ? (
                  <div className="py-10 px-4 text-center space-y-2 text-[12.5px] text-[var(--text-muted)]">
                    <GitBranch size={24} className="mx-auto opacity-40" />
                    <div className="font-semibold text-[var(--text-primary)]">
                      Git 동기화가 연결되어 있지 않습니다
                    </div>
                    <p className="text-[11.5px] leading-relaxed">
                      좌측 하단 ☁️ 클라우드 동기화에서 Git 원격 저장소를 연결하면 이 문서의 모든 커밋 브랜치 트리를 여기서 보고 바로 꺼낼 수 있습니다.
                    </p>
                  </div>
                ) : gitGraph.rows.length === 0 ? (
                  <div className="py-10 px-4 text-center text-[12.5px] text-[var(--text-muted)]">
                    이 문서에 아직 Git 커밋 기록이 없습니다. 동기화 후 다시 확인해 보세요.
                  </div>
                ) : (
                  <div className="relative">
                    {gitGraph.rows.map((row, rowIdx) => {
                      const isSelected = row.commit.hash === selectedCommitHash;
                      const cx = 14 + row.lane * LANE_W;
                      const cy = ROW_H / 2;
                      return (
                        <button
                          key={row.commit.hash}
                          type="button"
                          onClick={() => setSelectedCommitHash(row.commit.hash)}
                          style={{ height: ROW_H }}
                          className={`w-full flex items-center text-left pr-3 transition-colors border-b border-[var(--border-subtle)]/40 ${
                            isSelected ? 'bg-blue-500/12' : 'hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          {/* SVG Branch Graph Lane */}
                          <svg
                            width={graphW}
                            height={ROW_H}
                            className="shrink-0 overflow-visible"
                          >
                            {/* Vertical rails from top */}
                            {rowIdx > 0 &&
                              row.activeLanes.map((l) => (
                                <line
                                  key={`top-${l}`}
                                  x1={14 + l * LANE_W}
                                  y1={0}
                                  x2={14 + l * LANE_W}
                                  y2={cy}
                                  stroke={LANE_COLORS[l % LANE_COLORS.length]}
                                  strokeWidth={2}
                                  strokeOpacity={0.7}
                                />
                              ))}
                            {/* Curves / rails to parents below */}
                            {rowIdx < gitGraph.rows.length - 1 &&
                              row.parentLanes.map((pl, idx) => {
                                const px = 14 + pl * LANE_W;
                                const col = LANE_COLORS[pl % LANE_COLORS.length];
                                if (pl === row.lane) {
                                  return (
                                    <line
                                      key={`bot-${idx}-${pl}`}
                                      x1={cx}
                                      y1={cy}
                                      x2={px}
                                      y2={ROW_H}
                                      stroke={col}
                                      strokeWidth={2}
                                      strokeOpacity={0.75}
                                    />
                                  );
                                }
                                return (
                                  <path
                                    key={`bot-${idx}-${pl}`}
                                    d={`M ${cx} ${cy} C ${cx} ${cy + 16}, ${px} ${ROW_H - 16}, ${px} ${ROW_H}`}
                                    fill="none"
                                    stroke={col}
                                    strokeWidth={2}
                                    strokeOpacity={0.75}
                                  />
                                );
                              })}
                            {/* Commit Node Dot */}
                            <circle
                              cx={cx}
                              cy={cy}
                              r={isSelected ? 5.5 : 4.2}
                              fill={row.color}
                              stroke="var(--bg-elevated)"
                              strokeWidth={2}
                            />
                          </svg>

                          {/* Commit Metadata */}
                          <div className="min-w-0 flex-1 py-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-semibold text-[12px] truncate flex-1">
                                {row.commit.subject}
                              </span>
                              <code className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">
                                {row.commit.shortHash}
                              </code>
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[10.5px] text-[var(--text-muted)] truncate">
                              {row.commit.refs.slice(0, 2).map((ref) => (
                                <span
                                  key={ref}
                                  className="px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-medium text-[9.5px] shrink-0"
                                >
                                  {ref.replace(/^HEAD -> /, 'HEAD: ')}
                                </span>
                              ))}
                              <span className="truncate">
                                {row.commit.author} ·{' '}
                                {row.commit.date
                                  ? new Date(row.commit.date).toLocaleDateString('ko-KR', {
                                      month: 'short',
                                      day: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })
                                  : ''}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Commit Content Preview & Extract/Restore */}
            <div className="flex-1 flex flex-col min-w-0">
              {selectedCommit && (
                <div className="px-5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/30 flex items-center justify-between gap-2 text-[12px] shrink-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <GitCommit size={14} className="text-blue-500 shrink-0" />
                    <span className="font-semibold truncate">{selectedCommit.subject}</span>
                  </div>
                  <code className="px-2 py-0.5 rounded bg-[var(--bg-active)] font-mono text-[11px] shrink-0">
                    {selectedCommit.shortHash}
                  </code>
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-5">
                {commitPreviewLoading ? (
                  <div className="h-full flex items-center justify-center gap-2 text-[13px] text-[var(--text-muted)]">
                    <Loader2 size={16} className="animate-spin" />
                    커밋 시점의 문서 불러오는 중...
                  </div>
                ) : commitPreview ? (
                  <pre className="whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed text-[var(--text-primary)]">
                    {commitPreview.content || '(빈 문서)'}
                  </pre>
                ) : (
                  <div className="h-full flex items-center justify-center text-[13px] text-[var(--text-muted)]">
                    왼쪽 커밋 트리에서 확인하고 싶은 시점을 선택하세요.
                  </div>
                )}
              </div>

              {commitPreview && (
                <div className="px-5 py-3 border-t border-[var(--border-subtle)] flex items-center justify-end gap-2 bg-[var(--bg-sidebar)]/40 shrink-0">
                  {onExtractAsNewNote && (
                    <button
                      type="button"
                      onClick={() => {
                        onExtractAsNewNote(
                          `${commitPreview.title || page.title || '문서'} (${commitPreview.commitHash.slice(0, 7)})`,
                          commitPreview.content
                        );
                        onClose();
                      }}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium"
                    >
                      <FilePlus2 size={14} className="text-emerald-500" />
                      새 노트로 꺼내기
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await storage.saveHistoryNow(page);
                      onRestoreContent(commitPreview.content);
                      onClose();
                    }}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12.5px] font-medium"
                  >
                    <RotateCcw size={14} />
                    이 커밋으로 복원
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
