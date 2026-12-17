import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronRight,
  ChevronDown,
  Plus,
  Search,
  Trash2,
  Star,
  FileText,
  Database,
  FolderOpen,
  Sun,
  Moon,
  Upload,
  MoreHorizontal,
  Copy,
  Download,
  RotateCcw,
  X,
  FolderSync,
  CalendarDays,
  Pencil,
  Cloud,
  Zap,
  Hash,
  Palette,
  Folder,
  FolderPlus,
  BookOpen,
  Bot,
  ArrowUpCircle,
  CheckSquare,
  Square,
  FolderInput,
  Tag,
  ArrowUp,
  ArrowDown,
  Home,
  Settings,
} from 'lucide-react';
import { CloudStatus, PageDoc, ThemeMode, UpdateCheckResult, VaultInfo } from '../types';
import { THEME_PRESETS } from '../constants/presets';
import { fmtShortcut, isWindowsPlatform } from '../utils/platform';

interface SidebarProps {
  pages: PageDoc[];
  folders: string[];
  activePageId: string | null;
  vaultInfo: VaultInfo;
  cloudStatus: CloudStatus | null;
  width: number;
  isDark: boolean;
  themeMode: ThemeMode;
  onResizeStart: (e: React.MouseEvent) => void;
  onSelectPage: (id: string) => void;
  onOpenDailyNote: () => void;
  onOpenHome: () => void;
  homeActive: boolean;
  onOpenQuickCapture: () => void;
  onOpenCloudSync: () => void;
  onPullCloud: () => void;
  onOpenGuide: () => void;
  onOpenSettings: () => void;
  onOpenAgentBridge: () => void;
  updateInfo: UpdateCheckResult | null;
  checkingUpdate: boolean;
  onCheckUpdate: () => void;
  onCreateFolder: (relativePath: string) => void;
  onRenameFolder: (oldPath: string, newName: string) => void;
  onMoveFolder: (sourcePath: string, targetParentPath: string) => void;
  onDeleteFolder: (relativePath: string) => void;
  onOpenFolderInExplorer: (relativePath: string) => void;
  onMovePageToFolder: (pageId: string, folderPath: string) => void;
  onCreatePage: (parentId: string | null, type?: 'page' | 'database', folder?: string) => void;
  onOpenNewNote: (opts?: { tag?: string; folder?: string }) => void;
  onRenamePage: (pageId: string, newTitle: string) => void;
  onDuplicatePage: (page: PageDoc) => void;
  onToggleFavorite: (page: PageDoc) => void;
  onTrashPage: (page: PageDoc) => void;
  onRestorePage: (page: PageDoc) => void;
  onDeleteForever: (pageId: string) => void;
  onReparentPage: (pageId: string, newParentId: string | null) => void;
  onConvertPageToFolder: (page: PageDoc) => void;
  onReorderPage: (sourceId: string, targetId: string, position: 'before' | 'after') => void;
  onBulkMoveToFolder: (pageIds: string[], folderPath: string) => void;
  onBulkAddTag: (pageIds: string[], tag: string) => void;
  onBulkFavorite: (pageIds: string[]) => void;
  onBulkTrash: (pageIds: string[]) => void;
  onOpenSearch: () => void;
  onOpenTagExplorer: (initialTag?: string | null) => void;
  onImportMarkdown: () => void;
  onExportMarkdown: (page: PageDoc) => void;
  onChooseVault: () => void;
  onOpenVaultInFinder: () => void;
  uiFontScale: number;
  onChangeUiFontScale: (scale: number) => void;
  onSelectTheme: (theme: ThemeMode) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  pages,
  folders,
  activePageId,
  vaultInfo,
  cloudStatus,
  width,
  themeMode,
  onResizeStart,
  onSelectPage,
  onOpenDailyNote,
  onOpenHome,
  homeActive,
  onOpenQuickCapture,
  onOpenCloudSync,
  onPullCloud,
  onOpenGuide,
  onOpenSettings,
  onOpenAgentBridge,
  updateInfo,
  checkingUpdate,
  onCheckUpdate,
  onCreateFolder,
  onRenameFolder,
  onMoveFolder,
  onDeleteFolder,
  onOpenFolderInExplorer,
  onMovePageToFolder,
  onCreatePage,
  onOpenNewNote,
  onRenamePage,
  onDuplicatePage,
  onToggleFavorite,
  onTrashPage,
  onRestorePage,
  onDeleteForever,
  onReparentPage,
  onConvertPageToFolder,
  onReorderPage,
  onBulkMoveToFolder,
  onBulkAddTag,
  onBulkFavorite,
  onBulkTrash,
  onOpenSearch,
  onOpenTagExplorer,
  onImportMarkdown,
  onExportMarkdown,
  onChooseVault,
  onOpenVaultInFinder,
  uiFontScale,
  onChangeUiFontScale,
  onSelectTheme,
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    pg_welcome: true,
  });
  const [trashOpen, setTrashOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [trashQuery, setTrashQuery] = useState('');
  const [menuPageState, setMenuPageState] = useState<{
    page: PageDoc;
    top: number;
    left: number;
  } | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedPageIds, setSelectedPageIds] = useState<Set<string>>(new Set());
  const [lastSelectedPageId, setLastSelectedPageId] = useState<string | null>(null);
  const [bulkFolderOpen, setBulkFolderOpen] = useState(false);
  const [bulkTagOpen, setBulkTagOpen] = useState(false);
  const [bulkTagText, setBulkTagText] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [showAllTags, setShowAllTags] = useState(false);
  const [tagFilter, setTagFilter] = useState('');
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem('folio_sidebar_sections_v1');
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return {};
  });
  const toggleSection = (key: string) => {
    setCollapsedSections((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem('folio_sidebar_sections_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };
  const [addingFolderParent, setAddingFolderParent] = useState<string | null>(null); // '' = root, 'a/b' = subfolder
  const [newFolderName, setNewFolderName] = useState('');
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [folderMenuState, setFolderMenuState] = useState<{
    path: string;
    name: string;
    top: number;
    left: number;
  } | null>(null);
  const [renamingFolderPath, setRenamingFolderPath] = useState<string | null>(null);
  const [renameFolderText, setRenameFolderText] = useState('');
  const [dragOverFolderPath, setDragOverFolderPath] = useState<string | null>(null);
  const [folderDropPos, setFolderDropPos] = useState<'before' | 'inside' | 'after'>('inside');
  const [pageDropPos, setPageDropPos] = useState<'before' | 'inside' | 'after'>('inside');
  const [dragOverPageRoot, setDragOverPageRoot] = useState(false);
  const [dragOverFolderRoot, setDragOverFolderRoot] = useState(false);
  const [draggedFolderPath, setDraggedFolderPath] = useState<string | null>(null);
  const [folderOrderMap, setFolderOrderMap] = useState<Record<string, string[]>>(() => {
    try {
      const raw = localStorage.getItem('folio_folder_order_v1');
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return {};
  });

  const saveFolderOrderMap = (next: Record<string, string[]>) => {
    setFolderOrderMap(next);
    try {
      localStorage.setItem('folio_folder_order_v1', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const activePages = useMemo(() => pages.filter((p) => !p.isTrashed), [pages]);
  const trashedPages = useMemo(() => pages.filter((p) => p.isTrashed), [pages]);

  const pageMap = useMemo(() => {
    const map = new Map<string, PageDoc>();
    activePages.forEach((p) => map.set(p.id, p));
    return map;
  }, [activePages]);

  const rootDatabases = useMemo(
    () =>
      activePages
        .filter((p) => p.type === 'database' && !p.parentId && !p.folder)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [activePages]
  );

  // Children grouped by parentId (root databases live in their own Databases section)
  const childrenMap = useMemo(() => {
    const map = new Map<string, PageDoc[]>();
    for (const p of activePages) {
      const parentExists = p.parentId && pageMap.has(p.parentId);
      if (!parentExists && !p.folder && p.type === 'database') continue;
      const key = parentExists ? p.parentId! : '__root__';
      const arr = map.get(key) || [];
      arr.push(p);
      map.set(key, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    }
    return map;
  }, [activePages, pageMap]);

  const favorites = useMemo(
    () => activePages.filter((p) => p.isFavorite),
    [activePages]
  );

  // Aggregate #tags from both database item props and inline markdown content
  const tagMap = useMemo(() => {
    const map = new Map<string, PageDoc[]>();
    const inlineRegex = /(?:^|\s)#([가-힣a-zA-Z0-9_-]{1,24})/g;
    for (const p of activePages) {
      const pageTags = new Set<string>(p.props?.tags || []);
      let m: RegExpExecArray | null;
      inlineRegex.lastIndex = 0;
      while ((m = inlineRegex.exec(p.content || '')) !== null) {
        pageTags.add(m[1]);
      }
      for (const tag of pageTags) {
        const arr = map.get(tag) || [];
        arr.push(p);
        map.set(tag, arr);
      }
    }
    return map;
  }, [activePages]);

  const sortedTags = useMemo(
    () => Array.from(tagMap.entries()).sort((a, b) => b[1].length - a[1].length),
    [tagMap]
  );

  // Build infinite-depth nested OS folder tree from flat relative paths (e.g. "개발 업무/3D 설계")
  interface FolderTreeNode {
    name: string;
    fullPath: string;
    children: FolderTreeNode[];
  }

  const folderTree = useMemo<FolderTreeNode[]>(() => {
    const nodeMap = new Map<string, FolderTreeNode>();
    const roots: FolderTreeNode[] = [];

    const ensureNode = (fullPath: string): FolderTreeNode => {
      const existing = nodeMap.get(fullPath);
      if (existing) return existing;
      const parts = fullPath.split('/');
      const name = parts[parts.length - 1];
      const node: FolderTreeNode = { name, fullPath, children: [] };
      nodeMap.set(fullPath, node);
      if (parts.length === 1) {
        roots.push(node);
      } else {
        const parent = ensureNode(parts.slice(0, -1).join('/'));
        parent.children.push(node);
      }
      return node;
    };

    for (const f of folders) {
      if (f) ensureNode(f);
    }

    const sortRec = (nodes: FolderTreeNode[], parentKey: string) => {
      const savedOrder = folderOrderMap[parentKey] || [];
      nodes.sort((a, b) => {
        const ia = savedOrder.indexOf(a.fullPath);
        const ib = savedOrder.indexOf(b.fullPath);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.name.localeCompare(b.name);
      });
      nodes.forEach((n) => sortRec(n.children, n.fullPath));
    };
    sortRec(roots, '__root__');
    return roots;
  }, [folders, folderOrderMap]);

  const getParentFolderKey = (fullPath: string) => {
    const idx = fullPath.lastIndexOf('/');
    return idx === -1 ? '__root__' : fullPath.slice(0, idx);
  };

  const getSortedSiblingPaths = (parentKey: string): string[] => {
    const findSiblings = (nodes: FolderTreeNode[]): FolderTreeNode[] | null => {
      if (parentKey === '__root__') return nodes;
      for (const n of nodes) {
        if (n.fullPath === parentKey) return n.children;
        const deeper = findSiblings(n.children);
        if (deeper) return deeper;
      }
      return null;
    };
    return (findSiblings(folderTree) || []).map((n) => n.fullPath);
  };

  const moveFolderOrder = (fullPath: string, direction: 'up' | 'down') => {
    const parentKey = getParentFolderKey(fullPath);
    const siblings = getSortedSiblingPaths(parentKey);
    const idx = siblings.indexOf(fullPath);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= siblings.length) return;
    const next = [...siblings];
    [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
    saveFolderOrderMap({ ...folderOrderMap, [parentKey]: next });
  };

  const reorderFolderByDrop = (
    sourcePath: string,
    targetPath: string,
    position: 'before' | 'inside' | 'after'
  ) => {
    if (!sourcePath || !targetPath || sourcePath === targetPath) return;
    if (targetPath.startsWith(`${sourcePath}/`)) return;

    if (position === 'inside') {
      // Move OS folder inside targetPath
      onMoveFolder(sourcePath, targetPath);
      setExpandedFolders((prev) => ({ ...prev, [targetPath]: true }));
      return;
    }

    const srcParent = getParentFolderKey(sourcePath);
    const tgtParent = getParentFolderKey(targetPath);

    if (srcParent !== tgtParent) {
      // Move OS folder to the same parent as targetPath!
      onMoveFolder(sourcePath, tgtParent === '__root__' ? '' : tgtParent);
      return;
    }

    const siblings = getSortedSiblingPaths(srcParent);
    const fromIdx = siblings.indexOf(sourcePath);
    const toIdx = siblings.indexOf(targetPath);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...siblings];
    const [moved] = next.splice(fromIdx, 1);
    const adjustedTargetIdx = next.indexOf(targetPath);
    const insertAt = position === 'after' ? adjustedTargetIdx + 1 : adjustedTargetIdx;
    next.splice(insertAt, 0, moved);
    saveFolderOrderMap({ ...folderOrderMap, [srcParent]: next });
  };

  const submitNewFolder = (parentPath: string) => {
    const clean = newFolderName.trim().replace(/^\/+|\/+$/g, '');
    if (!clean) {
      setAddingFolderParent(null);
      return;
    }
    const target = parentPath ? `${parentPath}/${clean}` : clean;
    onCreateFolder(target);
    if (parentPath) {
      setExpandedFolders((prev) => ({ ...prev, [parentPath]: true, [target]: true }));
    } else {
      setExpandedFolders((prev) => ({ ...prev, [target]: true }));
    }
    setNewFolderName('');
    setAddingFolderParent(null);
  };

  const renderFolderTree = (nodes: FolderTreeNode[], depth: number): React.ReactNode => {
    return nodes.map((node) => {
      const folderPages = activePages.filter((p) => (p.folder || '') === node.fullPath);
      const isOpen = Boolean(expandedFolders[node.fullPath]);
      const isDragTarget = dragOverFolderPath === node.fullPath;
      const totalInside = folderPages.length + node.children.length;

      return (
        <div key={node.fullPath}>
          <div
            draggable={renamingFolderPath !== node.fullPath}
            onDragStart={(e) => {
              e.stopPropagation();
              setDraggedFolderPath(node.fullPath);
              e.dataTransfer.setData('application/x-folio-folder', node.fullPath);
              e.dataTransfer.effectAllowed = 'move';
            }}
            onDragEnd={() => {
              setDraggedFolderPath(null);
              setDragOverFolderPath(null);
            }}
            onDragOver={(e) => {
              if (draggedId) {
                e.preventDefault();
                setDragOverFolderPath(node.fullPath);
                setFolderDropPos('inside');
                return;
              }
              if (
                draggedFolderPath &&
                draggedFolderPath !== node.fullPath &&
                !node.fullPath.startsWith(`${draggedFolderPath}/`)
              ) {
                e.preventDefault();
                const rect = e.currentTarget.getBoundingClientRect();
                const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
                const pos: 'before' | 'inside' | 'after' =
                  relY < 0.28 ? 'before' : relY > 0.72 ? 'after' : 'inside';
                setDragOverFolderPath(node.fullPath);
                setFolderDropPos(pos);
              }
            }}
            onDragLeave={() => {
              if (dragOverFolderPath === node.fullPath) setDragOverFolderPath(null);
            }}
            onDrop={(e) => {
              if (draggedFolderPath && draggedFolderPath !== node.fullPath) {
                e.preventDefault();
                e.stopPropagation();
                reorderFolderByDrop(draggedFolderPath, node.fullPath, folderDropPos);
                setDraggedFolderPath(null);
                setDragOverFolderPath(null);
                return;
              }
              if (draggedId) {
                e.preventDefault();
                onMovePageToFolder(draggedId, node.fullPath);
                setExpandedFolders((prev) => ({ ...prev, [node.fullPath]: true }));
                setDraggedId(null);
                setDragOverFolderPath(null);
              }
            }}
            onClick={() =>
              setExpandedFolders((prev) => ({ ...prev, [node.fullPath]: !prev[node.fullPath] }))
            }
            style={{ paddingLeft: `${6 + depth * 14}px` }}
            className={`group relative flex items-center justify-between gap-1 pr-1.5 py-1 rounded-md cursor-pointer text-[13px] transition-colors ${
              isDragTarget && folderDropPos === 'before'
                ? 'border-t-2 border-blue-500 bg-blue-500/5'
                : isDragTarget && folderDropPos === 'after'
                ? 'border-b-2 border-blue-500 bg-blue-500/5'
                : isDragTarget
                ? 'ring-2 ring-blue-500/70 bg-blue-500/10'
                : 'hover:bg-[var(--bg-hover)]'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              {isOpen ? (
                <ChevronDown size={12} className="text-[var(--text-muted)] shrink-0" />
              ) : (
                <ChevronRight size={12} className="text-[var(--text-muted)] shrink-0" />
              )}
              <Folder size={13} className="text-amber-500 shrink-0" />
              {renamingFolderPath === node.fullPath ? (
                <input
                  type="text"
                  autoFocus
                  value={renameFolderText}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setRenameFolderText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      if (renameFolderText.trim()) {
                        onRenameFolder(node.fullPath, renameFolderText.trim());
                      }
                      setRenamingFolderPath(null);
                    } else if (e.key === 'Escape') {
                      setRenamingFolderPath(null);
                    }
                  }}
                  onBlur={() => {
                    if (renameFolderText.trim()) {
                      onRenameFolder(node.fullPath, renameFolderText.trim());
                    }
                    setRenamingFolderPath(null);
                  }}
                  className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-[var(--bg-primary)] border border-blue-500 text-[12.5px] outline-none"
                />
              ) : (
                <span className="truncate">{node.name}</span>
              )}
              {totalInside > 0 && renamingFolderPath !== node.fullPath && (
                <span className="text-[10.5px] text-[var(--text-muted)] shrink-0 group-hover:hidden">
                  {totalInside}
                </span>
              )}
            </div>

            <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpandedFolders((prev) => ({ ...prev, [node.fullPath]: true }));
                  setNewFolderName('');
                  setAddingFolderParent(node.fullPath);
                }}
                className="p-0.5 rounded hover:bg-[var(--bg-active)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                title={`"${node.name}" 안에 하위 폴더 추가`}
              >
                <FolderPlus size={12} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpandedFolders((prev) => ({ ...prev, [node.fullPath]: true }));
                  onCreatePage(null, 'page', node.fullPath);
                }}
                className="p-0.5 rounded hover:bg-[var(--bg-active)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                title={`"${node.name}" 안에 새 페이지 추가`}
              >
                <Plus size={12} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (folderMenuState?.path === node.fullPath) {
                    setFolderMenuState(null);
                    return;
                  }
                  const rect = e.currentTarget.getBoundingClientRect();
                  const menuHeight = 290;
                  const top =
                    rect.bottom + menuHeight > window.innerHeight - 12
                      ? Math.max(12, rect.top - menuHeight)
                      : rect.bottom + 4;
                  const left = Math.min(window.innerWidth - 190, Math.max(12, rect.left - 130));
                  setFolderMenuState({ path: node.fullPath, name: node.name, top, left });
                }}
                className="p-0.5 rounded hover:bg-[var(--bg-active)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                title="폴더 더보기 (이름 변경 · 삭제)"
              >
                <MoreHorizontal size={12} />
              </button>
            </div>
          </div>

          {/* Inline Subfolder Input right inside this folder */}
          {addingFolderParent === node.fullPath && (
            <div
              style={{ paddingLeft: `${20 + depth * 14}px` }}
              className="pr-2 py-1 flex items-center gap-1"
            >
              <Folder size={12} className="text-amber-500 shrink-0" />
              <input
                type="text"
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    submitNewFolder(node.fullPath);
                  } else if (e.key === 'Escape') {
                    setAddingFolderParent(null);
                  }
                }}
                onBlur={() => submitNewFolder(node.fullPath)}
                placeholder="하위 폴더 이름..."
                className="flex-1 min-w-0 px-2 py-0.5 rounded bg-[var(--bg-primary)] border border-blue-500 text-[12px] outline-none"
              />
            </div>
          )}

          {/* Expanded Children: Subfolders first, then Pages */}
          {isOpen && (
            <div>
              {node.children.length > 0 && renderFolderTree(node.children, depth + 1)}
              {folderPages.map((fp) => (
                <div
                  key={`fp-${fp.id}`}
                  draggable
                  onDragStart={(e) => {
                    setDraggedId(fp.id);
                    e.dataTransfer.setData('application/x-folio-page-id', fp.id);
                    e.dataTransfer.setData('text/plain', fp.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setDragOverFolderPath(null);
                  }}
                  onClick={() => onSelectPage(fp.id)}
                  style={{ paddingLeft: `${22 + depth * 14}px` }}
                  className={`flex items-center gap-1.5 pr-2 py-1 rounded-md cursor-pointer text-[12.5px] ${
                    activePageId === fp.id
                      ? 'bg-[var(--bg-active)] font-medium'
                      : 'hover:bg-[var(--bg-hover)] text-[var(--text-primary)]/85'
                  }`}
                >
                  <span className="shrink-0">{fp.icon || (fp.type === 'database' ? '🗂️' : '📄')}</span>
                  <span className="truncate">{fp.title || '제목 없음'}</span>
                </div>
              ))}
              {node.children.length === 0 && folderPages.length === 0 && addingFolderParent !== node.fullPath && (
                <div
                  style={{ paddingLeft: `${24 + depth * 14}px` }}
                  className="py-0.5 text-[11.5px] text-[var(--text-muted)]"
                >
                  비어 있음
                </div>
              )}
            </div>
          )}
        </div>
      );
    });
  };

  const isDescendant = (potentialChildId: string, ancestorId: string): boolean => {
    let cur = pageMap.get(potentialChildId);
    let guard = 0;
    while (cur && cur.parentId && guard < 30) {
      if (cur.parentId === ancestorId) return true;
      cur = pageMap.get(cur.parentId);
      guard++;
    }
    return false;
  };

  const toggleExpand = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderTree = (parentKey: string, depth: number) => {
    const list = childrenMap.get(parentKey) || [];
    if (list.length === 0) return null;

    return list.map((page) => {
      const children = childrenMap.get(page.id) || [];
      const isExpanded = Boolean(expanded[page.id]);
      const isActive = activePageId === page.id;
      const isDragTarget = dragOverId === page.id && draggedId !== page.id;

      return (
        <div key={page.id}>
          <div
            draggable
            onDragStart={(e) => {
              setDraggedId(page.id);
              e.dataTransfer.setData('application/x-folio-page-id', page.id);
              e.dataTransfer.setData('text/plain', page.id);
              e.dataTransfer.effectAllowed = 'move';
            }}
            onDragEnd={() => {
              setDraggedId(null);
              setDragOverId(null);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (draggedId && draggedId !== page.id && !isDescendant(page.id, draggedId)) {
                const rect = e.currentTarget.getBoundingClientRect();
                const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
                const pos: 'before' | 'inside' | 'after' =
                  relY < 0.28 ? 'before' : relY > 0.72 ? 'after' : 'inside';
                setDragOverId(page.id);
                setPageDropPos(pos);
              }
            }}
            onDragLeave={() => {
              if (dragOverId === page.id) setDragOverId(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const sourceId = draggedId || e.dataTransfer.getData('text/plain');
              if (sourceId && sourceId !== page.id && !isDescendant(page.id, sourceId)) {
                if (pageDropPos === 'inside') {
                  onReparentPage(sourceId, page.id);
                  setExpanded((prev) => ({ ...prev, [page.id]: true }));
                } else {
                  onReorderPage(sourceId, page.id, pageDropPos);
                }
              }
              setDraggedId(null);
              setDragOverId(null);
            }}
            onClick={(e) => {
              if (e.shiftKey && lastSelectedPageId) {
                e.preventDefault();
                const ordered = activePages.map((p) => p.id);
                const i1 = ordered.indexOf(lastSelectedPageId);
                const i2 = ordered.indexOf(page.id);
                if (i1 !== -1 && i2 !== -1) {
                  const [start, end] = i1 < i2 ? [i1, i2] : [i2, i1];
                  setSelectedPageIds((prev) => {
                    const next = new Set(prev);
                    for (let idx = start; idx <= end; idx++) next.add(ordered[idx]);
                    return next;
                  });
                  return;
                }
              }
              if (e.metaKey || e.ctrlKey || multiSelectMode) {
                e.preventDefault();
                setSelectedPageIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(page.id)) next.delete(page.id);
                  else next.add(page.id);
                  return next;
                });
                setLastSelectedPageId(page.id);
                return;
              }
              setLastSelectedPageId(page.id);
              onSelectPage(page.id);
            }}
            style={{ paddingLeft: `${8 + depth * 15}px` }}
            className={`group relative flex items-center gap-1 pr-2 py-[5px] mx-1.5 rounded-md cursor-pointer text-[13.5px] select-none transition-colors ${
              selectedPageIds.has(page.id)
                ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 font-medium ring-1 ring-blue-500/40'
                : isActive
                ? 'bg-[var(--bg-active)] font-medium text-[var(--text-primary)]'
                : 'text-[var(--text-primary)]/85 hover:bg-[var(--bg-hover)]'
            } ${
              isDragTarget && pageDropPos === 'before'
                ? 'border-t-2 border-blue-500'
                : isDragTarget && pageDropPos === 'after'
                ? 'border-b-2 border-blue-500'
                : isDragTarget
                ? 'ring-2 ring-blue-500/70 bg-blue-500/10'
                : ''
            }`}
          >
            {(multiSelectMode || selectedPageIds.size > 0) && (
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedPageIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(page.id)) next.delete(page.id);
                    else next.add(page.id);
                    return next;
                  });
                  setLastSelectedPageId(page.id);
                }}
                className="shrink-0 text-blue-500 mr-0.5"
              >
                {selectedPageIds.has(page.id) ? <CheckSquare size={14} /> : <Square size={14} className="text-[var(--text-muted)]" />}
              </span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleExpand(page.id);
              }}
              className={`w-4 h-4 flex items-center justify-center rounded hover:bg-[var(--bg-active)] text-[var(--text-muted)] shrink-0 ${
                children.length === 0 ? 'opacity-25 group-hover:opacity-60' : ''
              }`}
              title={isExpanded ? '접기' : '펼치기'}
            >
              {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </button>

            <span className="w-5 text-center shrink-0 text-[14px] leading-none">
              {page.icon ? (
                page.icon
              ) : page.type === 'database' ? (
                <Database size={14} className="inline text-[var(--text-muted)]" />
              ) : (
                <FileText size={14} className="inline text-[var(--text-muted)]" />
              )}
            </span>

            {renamingId === page.id ? (
              <input
                type="text"
                autoFocus
                value={renameText}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setRenameText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    onRenamePage(page.id, renameText);
                    setRenamingId(null);
                  } else if (e.key === 'Escape') {
                    setRenamingId(null);
                  }
                }}
                onBlur={() => {
                  onRenamePage(page.id, renameText);
                  setRenamingId(null);
                }}
                className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-[var(--bg-primary)] border border-blue-500 text-[13px] outline-none"
              />
            ) : (
              <span className="truncate flex-1">{page.title || '제목 없음'}</span>
            )}

            {page.type === 'database' && (
              <span className="text-[10px] px-1 py-0.5 rounded bg-[var(--bg-active)] text-[var(--text-muted)] shrink-0 group-hover:hidden">
                DB
              </span>
            )}

            <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (menuPageState?.page.id === page.id) {
                    setMenuPageState(null);
                    return;
                  }
                  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                  const menuW = 184;
                  const menuH = 220;
                  const left = Math.min(window.innerWidth - menuW - 10, Math.max(10, rect.right - menuW));
                  const top =
                    rect.bottom + menuH > window.innerHeight - 10
                      ? Math.max(10, rect.top - menuH - 4)
                      : rect.bottom + 4;
                  setMenuPageState({ page, top, left });
                }}
                className="p-1 rounded hover:bg-[var(--bg-active)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                data-tip="페이지 메뉴"
              >
                <MoreHorizontal size={13} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpanded((prev) => ({ ...prev, [page.id]: true }));
                  onCreatePage(page.id, 'page');
                }}
                className="p-1 rounded hover:bg-[var(--bg-active)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                title="하위 페이지 추가"
              >
                <Plus size={13} />
              </button>
            </div>
          </div>

          {isExpanded && (
            <div>
              {children.length > 0 ? (
                renderTree(page.id, depth + 1)
              ) : (
                <div
                  style={{ paddingLeft: `${30 + depth * 15}px` }}
                  className="py-1 text-[12px] text-[var(--text-muted)] select-none"
                >
                  하위 페이지 없음
                </div>
              )}
            </div>
          )}
        </div>
      );
    });
  };

  const windowInset = window.folio?.platform === 'darwin' ? Math.ceil(84 / uiFontScale) : 12;
  const stackVault = width - windowInset < 165;
  const filteredTrash = trashedPages.filter((p) =>
    (p.title || '제목 없음').toLowerCase().includes(trashQuery.toLowerCase())
  );

  return (
    <aside
      style={{ width }}
      className="relative h-full shrink-0 flex flex-col bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] select-none"
    >
      {/* Native macOS controls keep their physical size when the UI zoom changes. */}
      <div
        className={`app-drag flex min-h-11 items-center justify-between gap-1 pr-2.5 py-1 shrink-0 ${stackVault ? 'flex-col-reverse' : ''}`}
        style={{ paddingLeft: stackVault ? 10 : windowInset }}
      >
        <button
          type="button"
          onClick={onChooseVault}
          className="app-no-drag flex items-center gap-1.5 px-1.5 py-1 rounded-md hover:bg-[var(--bg-hover)] text-[13px] font-semibold min-w-0 text-left leading-snug"
          title={`보관함: ${vaultInfo.vaultPath}\n클릭하여 보관함 폴더 변경`}
        >
          <span className="w-4 h-4 rounded bg-gradient-to-br from-blue-500 to-indigo-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
            F
          </span>
          <span className="min-w-0 max-h-24 overflow-y-auto [overflow-wrap:anywhere]">{vaultInfo.vaultName}</span>
        </button>

        <div className={`app-no-drag flex shrink-0 items-center gap-0.5 ${stackVault ? 'self-end min-h-9' : ''}`}>
          <button
            type="button"
            onClick={onOpenVaultInFinder}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            title={isWindowsPlatform() ? '탐색기에서 마크다운 폴더 열기' : 'Finder에서 마크다운 폴더 열기'}
          >
            <FolderOpen size={14} />
          </button>
          <button
            type="button"
            onClick={() => onCreatePage(null, 'page')}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            title={`새 페이지 (${fmtShortcut('Cmd+N')})`}
          >
            <Plus size={15} />
          </button>
        </div>
      </div>

      {/* Minimal 2-Row Quick Actions (Bear / Craft / Linear style) */}
      <div className="px-2.5 pb-2.5 space-y-1.5 relative">
        {/* Row 1: Primary "+ 새 노트" Split CTA + Search Button */}
        <div className="flex items-center gap-1.5">
          <div className="flex-1 flex items-center rounded-lg bg-blue-600 hover:bg-blue-500 text-white shadow-sm overflow-hidden">
            <button
              type="button"
              onClick={() => onOpenNewNote()}
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 pl-2.5 pr-1.5 text-[12.5px] font-medium hover:bg-white/10"
              data-tip={`분류·태그별 새 노트 (${fmtShortcut('Cmd+Shift+N')})`}
              data-tip-align="left"
            >
              <Plus size={14} />
              <span>새 노트</span>
            </button>
            <button
              type="button"
              onClick={() => setCreateMenuOpen((v) => !v)}
              className="px-1.5 py-1.5 border-l border-white/20 hover:bg-white/15"
              data-tip="빠른 메모 · DB · 문서 가져오기"
            >
              <ChevronDown
                size={13}
                className={`transition-transform duration-200 ${createMenuOpen ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenSearch}
            className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)]/80 hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
            data-tip={`빠른 검색 (${fmtShortcut('Cmd+K')})`}
            data-tip-align="right"
          >
            <Search size={14} />
          </button>
        </div>

        {/* Create Dropdown Popover */}
        {createMenuOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setCreateMenuOpen(false)} />
            <div className="animate-folio-pop absolute left-2.5 right-2.5 top-10 z-50 p-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl space-y-0.5 text-[12.5px]">
              <button
                type="button"
                onClick={() => {
                  setCreateMenuOpen(false);
                  onCreatePage(null, 'page');
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-left"
              >
                <span className="flex items-center gap-2">
                  <FileText size={13} className="text-[var(--text-muted)]" />
                  빈 페이지 바로 만들기
                </span>
                <kbd className="text-[10px] text-[var(--text-muted)] font-mono">{fmtShortcut('⌘N')}</kbd>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateMenuOpen(false);
                  onOpenQuickCapture();
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-left"
              >
                <span className="flex items-center gap-2">
                  <Zap size={13} className="text-amber-500" />
                  빠른 메모 캡처
                </span>
                <kbd className="text-[10px] text-[var(--text-muted)] font-mono">{fmtShortcut('⌥⇧N')}</kbd>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateMenuOpen(false);
                  onCreatePage(null, 'database');
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-left"
              >
                <Database size={13} className="text-violet-500" />
                새 데이터베이스 (표/칸반/캘린더)
              </button>
              <div className="my-1 border-t border-[var(--border-subtle)]" />
              <button
                type="button"
                onClick={() => {
                  setCreateMenuOpen(false);
                  onImportMarkdown();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-left"
              >
                <Upload size={13} className="text-indigo-500" />
                문서 가져오기 (.hwpx · .docx · .pdf)
              </button>
            </div>
          </>
        )}

        {/* Row 2: Clean 3-Pill Quick Bar (Home / Today / Cloud Pull) */}
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[var(--bg-active)]/45 text-[11.5px]">
          <button
            type="button"
            onClick={onOpenHome}
            className={`flex items-center justify-center gap-1 py-1 rounded-md transition-all ${
              homeActive
                ? 'bg-[var(--bg-primary)] text-[var(--text-primary)] font-semibold shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
            data-tip="홈 대시보드 · 오늘의 일정"
            data-tip-align="left"
          >
            <Home size={12} className="text-blue-500" />
            <span>홈</span>
          </button>
          <button
            type="button"
            onClick={onOpenDailyNote}
            className="flex items-center justify-center gap-1 py-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-primary)]/70 transition-all"
            data-tip={`오늘의 데일리 노트 (${fmtShortcut('Cmd+Shift+T')})`}
          >
            <CalendarDays size={12} className="text-amber-500" />
            <span>오늘</span>
          </button>
          <button
            type="button"
            onClick={onPullCloud}
            className="flex items-center justify-center gap-1 py-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-primary)]/70 transition-all"
            data-tip="클라우드 · GitHub 안전 동기화"
            data-tip-align="right"
          >
            <Download size={12} className="text-emerald-500" />
            <span>동기화</span>
          </button>
        </div>
      </div>

      {/* Scrollable Tree */}
      <div
        className="flex-1 overflow-y-auto py-1 space-y-4"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          if (e.target === e.currentTarget && draggedId) {
            onReparentPage(draggedId, null);
            setDraggedId(null);
            setDragOverId(null);
          }
        }}
      >
        {/* Favorites (Collapsible with smooth accordion) */}
        {favorites.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => toggleSection('favorites')}
              className="w-full flex items-center gap-1 px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <ChevronDown
                size={11}
                className={`transition-transform duration-200 ${collapsedSections.favorites ? '-rotate-90' : ''}`}
              />
              <span>즐겨찾기</span>
            </button>
            <div className="folio-collapse" data-collapsed={Boolean(collapsedSections.favorites)}>
              <div className="space-y-0.5">
                {favorites.map((fav) => (
                  <div
                    key={`fav-${fav.id}`}
                    onClick={() => onSelectPage(fav.id)}
                    className={`flex items-center gap-2 px-3 py-[5px] mx-1.5 rounded-md cursor-pointer text-[13.5px] transition-colors ${
                      activePageId === fav.id
                        ? 'bg-[var(--bg-active)] font-medium text-[var(--text-primary)]'
                        : 'text-[var(--text-primary)]/85 hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <span className="text-[14px] shrink-0">
                      {fav.icon || (fav.type === 'database' ? '🗂️' : '📄')}
                    </span>
                    <span className="truncate flex-1">{fav.title || '제목 없음'}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Dedicated Databases Section (Collapsible) */}
        {rootDatabases.length > 0 && (
          <div>
            <div className="flex items-center justify-between px-3 pb-1">
              <button
                type="button"
                onClick={() => toggleSection('databases')}
                className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <ChevronDown
                  size={11}
                  className={`transition-transform duration-200 ${collapsedSections.databases ? '-rotate-90' : ''}`}
                />
                <span>데이터베이스 ({rootDatabases.length})</span>
              </button>
              <button
                type="button"
                onClick={() => onCreatePage(null, 'database')}
                className="p-0.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                data-tip="새 데이터베이스 추가"
                data-tip-align="right"
              >
                <Plus size={13} />
              </button>
            </div>
            <div className="folio-collapse" data-collapsed={Boolean(collapsedSections.databases)}>
              <div className="space-y-0.5">
                {rootDatabases.map((db) => {
                  const count = (childrenMap.get(db.id) || []).length;
                  return (
                    <div
                      key={`db-${db.id}`}
                      onClick={() => onSelectPage(db.id)}
                      className={`group flex items-center gap-2 px-3 py-[5px] mx-1.5 rounded-md cursor-pointer text-[13.5px] transition-colors ${
                        activePageId === db.id
                          ? 'bg-[var(--bg-active)] font-medium text-[var(--text-primary)]'
                          : 'text-[var(--text-primary)]/85 hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <span className="text-[14px] shrink-0">{db.icon || '🗂️'}</span>
                      <span className="truncate flex-1">{db.title || '새 데이터베이스'}</span>
                      <span className="text-[10.5px] text-[var(--text-muted)] group-hover:hidden shrink-0">
                        {count}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTrashPage(db);
                        }}
                        className="hidden group-hover:flex p-0.5 rounded hover:bg-rose-500/15 text-[var(--text-muted)] hover:text-rose-500 shrink-0"
                        data-tip="휴지통으로 이동"
                        data-tip-align="right"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Unified Workspace Tree: Folders + Personal Pages in ONE clean Obsidian/Finder-style tree */}
        <div>
          <div
            onDragOver={(e) => {
              if (draggedFolderPath || draggedId) {
                e.preventDefault();
                setDragOverPageRoot(true);
              }
            }}
            onDragLeave={() => setDragOverPageRoot(false)}
            onDrop={(e) => {
              if (draggedFolderPath) {
                e.preventDefault();
                onMoveFolder(draggedFolderPath, '');
                setDraggedFolderPath(null);
                setDragOverPageRoot(false);
                return;
              }
              if (draggedId) {
                e.preventDefault();
                onReparentPage(draggedId, null);
                onMovePageToFolder(draggedId, '');
                setDraggedId(null);
                setDragOverPageRoot(false);
              }
            }}
            className={`flex items-center justify-between px-3 py-1 mx-1 rounded-md transition-colors ${
              dragOverPageRoot ? 'ring-2 ring-blue-500 bg-blue-500/10' : ''
            }`}
          >
            <button
              type="button"
              onClick={() => toggleSection('notes')}
              className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <ChevronDown
                size={11}
                className={`transition-transform duration-200 ${collapsedSections.notes ? '-rotate-90' : ''}`}
              />
              <span>{dragOverPageRoot ? '⬆️ 여기에 놓아 최상위로 꺼내기' : '내 노트'}</span>
            </button>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => {
                  if (multiSelectMode || selectedPageIds.size > 0) {
                    setMultiSelectMode(false);
                    setSelectedPageIds(new Set());
                    setBulkFolderOpen(false);
                    setBulkTagOpen(false);
                  } else {
                    setMultiSelectMode(true);
                  }
                }}
                className={`px-1.5 py-0.5 rounded text-[10.5px] flex items-center gap-1 transition-colors ${
                  multiSelectMode || selectedPageIds.size > 0
                    ? 'bg-blue-600 text-white font-medium'
                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
                data-tip="다중 선택 모드 (이동·태그·일괄 삭제)"
              >
                <CheckSquare size={11} />
                {selectedPageIds.size > 0 ? `${selectedPageIds.size}선택` : '선택'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (collapsedSections.notes) toggleSection('notes');
                  setNewFolderName('');
                  setAddingFolderParent(addingFolderParent === '' ? null : '');
                }}
                className="p-0.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                data-tip="새 폴더 만들기"
              >
                <FolderPlus size={13} />
              </button>
              <button
                type="button"
                onClick={() => onCreatePage(null, 'page')}
                className="p-0.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                data-tip="최상위 페이지 추가"
              >
                <Plus size={13} />
              </button>
            </div>
          </div>

          <div className="folio-collapse" data-collapsed={Boolean(collapsedSections.notes)}>
            <div className="space-y-0.5">
              {addingFolderParent === '' && (
                <div className="px-3 pb-1.5 flex items-center gap-1">
                  <Folder size={12} className="text-amber-500 shrink-0" />
                  <input
                    type="text"
                    autoFocus
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                        submitNewFolder('');
                      } else if (e.key === 'Escape') {
                        setAddingFolderParent(null);
                      }
                    }}
                    onBlur={() => submitNewFolder('')}
                    placeholder="폴더명 (예: 설교 보관함)"
                    className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--bg-primary)] border border-blue-500 text-[12px] outline-none"
                  />
                </div>
              )}
              {folderTree.length > 0 && (
                <div className="px-2 space-y-0.5">{renderFolderTree(folderTree, 0)}</div>
              )}
              <div className="space-y-0.5">{renderTree('__root__', 0)}</div>
            </div>
          </div>
        </div>

        {/* Compact Tags Section -> Opens 2-Column Tag Explorer Modal */}
        {sortedTags.length > 0 && (
          <div className="px-2">
            <div className="px-1.5 pb-1.5 flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => toggleSection('tags')}
                className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <ChevronDown
                  size={11}
                  className={`transition-transform duration-200 ${collapsedSections.tags ? '-rotate-90' : ''}`}
                />
                <Hash size={11} />
                <span>태그 ({sortedTags.length})</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenTagExplorer(null)}
                className="text-[10.5px] text-blue-600 dark:text-blue-400 hover:underline font-medium"
                data-tip="전체 태그 검색 · 다중 태그 필터 탐색기 열기"
              >
                탐색기 →
              </button>
            </div>
            <div className="folio-collapse" data-collapsed={Boolean(collapsedSections.tags)}>
              <div className="flex flex-wrap gap-1 px-1">
                {sortedTags.slice(0, 8).map(([tag, list]) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onOpenTagExplorer(tag)}
                    className="px-2 py-0.5 rounded-md text-[11.5px] bg-[var(--bg-active)]/70 text-[var(--text-muted)] hover:bg-blue-500/15 hover:text-blue-600 dark:hover:text-blue-300 transition-colors"
                  >
                    #{tag} <span className="opacity-70">{list.length}</span>
                  </button>
                ))}
                {sortedTags.length > 8 && (
                  <button
                    type="button"
                    onClick={() => onOpenTagExplorer(null)}
                    className="px-2 py-0.5 rounded-md text-[11px] border border-dashed border-[var(--border-subtle)] text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 font-medium"
                  >
                    +{sortedTags.length - 8}개 전체 보기
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bulk Actions Bar when 1+ pages selected */}
      {selectedPageIds.size > 0 && (
        <div className="mx-2 mb-1.5 p-2 rounded-xl border border-blue-500/35 bg-blue-500/10 space-y-2 text-[11.5px] animate-folio-fade-up">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-blue-700 dark:text-blue-300">
              {selectedPageIds.size}개 노트 선택됨
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedPageIds(new Set(activePages.map((p) => p.id)))}
                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
              >
                전체
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedPageIds(new Set());
                  setMultiSelectMode(false);
                  setBulkFolderOpen(false);
                  setBulkTagOpen(false);
                }}
                className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                해제
              </button>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1">
            <button
              type="button"
              onClick={() => {
                setBulkFolderOpen((v) => !v);
                setBulkTagOpen(false);
              }}
              className="flex flex-col items-center gap-0.5 py-1.5 rounded-lg bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[10.5px]"
              title="선택한 노트를 폴더로 일괄 이동"
            >
              <FolderInput size={13} className="text-blue-500" />
              <span>이동</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setBulkTagOpen((v) => !v);
                setBulkFolderOpen(false);
              }}
              className="flex flex-col items-center gap-0.5 py-1.5 rounded-lg bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[10.5px]"
              title="선택한 노트에 #태그 일괄 추가"
            >
              <Tag size={13} className="text-emerald-500" />
              <span>태그</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onBulkFavorite(Array.from(selectedPageIds));
                setSelectedPageIds(new Set());
                setMultiSelectMode(false);
              }}
              className="flex flex-col items-center gap-0.5 py-1.5 rounded-lg bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[10.5px]"
              title="선택한 노트 즐겨찾기 추가"
            >
              <Star size={13} className="text-amber-500" />
              <span>즐겨찾기</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onBulkTrash(Array.from(selectedPageIds));
                setSelectedPageIds(new Set());
                setMultiSelectMode(false);
              }}
              className="flex flex-col items-center gap-0.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-[10.5px]"
              title="선택한 노트 휴지통으로 일괄 삭제"
            >
              <Trash2 size={13} />
              <span>삭제</span>
            </button>
          </div>

          {bulkFolderOpen && (
            <div className="max-h-32 overflow-y-auto rounded-lg bg-[var(--bg-primary)] border border-[var(--border-subtle)] p-1 space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  onBulkMoveToFolder(Array.from(selectedPageIds), '');
                  setSelectedPageIds(new Set());
                  setMultiSelectMode(false);
                  setBulkFolderOpen(false);
                }}
                className="w-full text-left px-2 py-1 rounded hover:bg-[var(--bg-hover)] text-[11.5px]"
              >
                📁 보관함 루트 (/)
              </button>
              {folders.map((f) => (
                <button
                  key={`bulk-f-${f}`}
                  type="button"
                  onClick={() => {
                    onBulkMoveToFolder(Array.from(selectedPageIds), f);
                    setSelectedPageIds(new Set());
                    setMultiSelectMode(false);
                    setBulkFolderOpen(false);
                  }}
                  className="w-full text-left px-2 py-1 rounded hover:bg-[var(--bg-hover)] text-[11.5px] truncate"
                >
                  📁 /{f}
                </button>
              ))}
            </div>
          )}

          {bulkTagOpen && (
            <div className="flex items-center gap-1">
              <input
                type="text"
                autoFocus
                value={bulkTagText}
                onChange={(e) => setBulkTagText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && bulkTagText.trim()) {
                    onBulkAddTag(Array.from(selectedPageIds), bulkTagText.trim());
                    setBulkTagText('');
                    setBulkTagOpen(false);
                    setSelectedPageIds(new Set());
                    setMultiSelectMode(false);
                  }
                }}
                placeholder="#태그 입력 후 Enter"
                className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--bg-primary)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 text-[11.5px]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!bulkTagText.trim()) return;
                  onBulkAddTag(Array.from(selectedPageIds), bulkTagText.trim());
                  setBulkTagText('');
                  setBulkTagOpen(false);
                  setSelectedPageIds(new Set());
                  setMultiSelectMode(false);
                }}
                className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-medium shrink-0"
              >
                적용
              </button>
            </div>
          )}
        </div>
      )}

      {/* Minimal Bottom Utility Dock (5 rows -> 1 clean icon dock + compact zoom/theme bar) */}
      <div className="px-2.5 py-2 border-t border-[var(--border-subtle)] space-y-1.5">
        {/* Update pill (only shown when a newer version is available) */}
        {updateInfo?.hasUpdate && (
          <button
            type="button"
            onClick={onCheckUpdate}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11.5px] font-medium hover:bg-emerald-500/20"
          >
            <span className="flex items-center gap-1.5">
              <ArrowUpCircle size={13} />
              새 버전 v{updateInfo.latestVersion}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500 text-white font-semibold">
              NEW
            </span>
          </button>
        )}

        {/* 1-Row Utility Icon Dock */}
        <div className="grid grid-cols-6 gap-1">
          <button
            type="button"
            onClick={onOpenCloudSync}
            className="relative flex items-center justify-center py-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            data-tip={`클라우드 동기화 (${
              cloudStatus?.activeProvider === 'google'
                ? 'Google Drive'
                : cloudStatus?.activeProvider === 'icloud'
                ? 'iCloud'
                : cloudStatus?.activeProvider === 'onedrive'
                ? 'OneDrive'
                : '로컬'
            })`}
            data-tip-pos="top"
            data-tip-align="left"
          >
            <Cloud
              size={15}
              className={
                cloudStatus?.activeProvider === 'google'
                  ? 'text-emerald-500'
                  : cloudStatus?.activeProvider === 'icloud'
                  ? 'text-blue-500'
                  : ''
              }
            />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center justify-center py-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            data-tip={`AI · 받아쓰기 설정 (${fmtShortcut('Cmd+,')})`}
            data-tip-pos="top"
          >
            <Settings size={15} />
          </button>

          <button
            type="button"
            onClick={onOpenAgentBridge}
            className="flex items-center justify-center py-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            data-tip={`외부 AI · 캘린더 연동 (${fmtShortcut('Cmd+Shift+A')})`}
            data-tip-pos="top"
          >
            <Bot size={15} className="text-violet-500" />
          </button>

          <button
            type="button"
            onClick={onOpenGuide}
            className="flex items-center justify-center py-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            data-tip="사용 가이드 & API 연동"
            data-tip-pos="top"
          >
            <BookOpen size={15} className="text-blue-500" />
          </button>

          <button
            type="button"
            onClick={onCheckUpdate}
            disabled={checkingUpdate}
            className="flex items-center justify-center py-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
            data-tip={`업데이트 확인 (현재 v${vaultInfo.appVersion || '1.7.0'})`}
            data-tip-pos="top"
          >
            <ArrowUpCircle size={15} />
          </button>

          <button
            type="button"
            onClick={() => setTrashOpen((v) => !v)}
            className="relative flex items-center justify-center py-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            data-tip={`휴지통 (${trashedPages.length}개)`}
            data-tip-pos="top"
            data-tip-align="right"
          >
            <Trash2 size={15} />
            {trashedPages.length > 0 && (
              <span className="absolute top-0.5 right-1.5 min-w-[14px] h-[14px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center leading-none">
                {trashedPages.length}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center justify-between gap-1 pt-0.5">
          <div
            className="flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-primary)] overflow-hidden text-[11px]"
            data-tip="화면 배율 조절 (80%~140%)"
            data-tip-pos="top"
            data-tip-align="left"
          >
            <button
              type="button"
              onClick={() => onChangeUiFontScale(Math.max(0.8, +(uiFontScale - 0.05).toFixed(2)))}
              className="px-1.5 py-1 hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] font-semibold"
            >
              A-
            </button>
            <button
              type="button"
              onClick={() => onChangeUiFontScale(1)}
              className="px-1.5 py-1 hover:bg-[var(--bg-hover)] text-[var(--text-muted)] tabular-nums border-x border-[var(--border-subtle)]"
            >
              {Math.round(uiFontScale * 100)}%
            </button>
            <button
              type="button"
              onClick={() => onChangeUiFontScale(Math.min(1.4, +(uiFontScale + 0.05).toFixed(2)))}
              className="px-1.5 py-1 hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] font-semibold"
            >
              A+
            </button>
          </div>

          <button
            type="button"
            onClick={onChooseVault}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            data-tip="보관함 폴더 변경"
            data-tip-pos="top"
          >
            <FolderSync size={13} className="shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setThemeOpen((v) => !v)}
            className="flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] max-w-[100px]"
            data-tip="색상 · 계절 · 날씨 테마 변경"
            data-tip-pos="top"
            data-tip-align="right"
          >
            <Palette size={13} className="shrink-0" />
            <span className="truncate">
              {THEME_PRESETS.find((t) => t.id === themeMode)?.label || '테마'}
            </span>
          </button>
        </div>
      </div>

      {/* Theme Picker Popover (Portaled to body so never clipped by Sidebar) */}
      {themeOpen &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[9980]" onClick={() => setThemeOpen(false)} />
            <div className="animate-folio-pop fixed left-3 bottom-14 z-[9990] w-[312px] max-h-[78vh] overflow-y-auto p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xl space-y-3.5 text-[12.5px]">
              <div className="flex items-center justify-between">
                <span className="font-semibold flex items-center gap-1.5">
                  <Palette size={14} className="text-blue-500" />
                  Appearance
                </span>
                <button
                  type="button"
                  onClick={() => setThemeOpen(false)}
                  className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
                >
                  <X size={13} />
                </button>
              </div>

              {(
                [
                  { group: 'basic', title: 'Essentials · 기본' },
                  { group: 'season', title: 'Seasons · 계절' },
                  { group: 'weather', title: 'Atmosphere · 날씨' },
                ] as const
              ).map(({ group, title }) => (
                <div key={group} className="space-y-1.5">
                  <div className="text-[10.5px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                    {title}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {THEME_PRESETS.filter((t) => t.group === group).map((preset) => {
                      const active = themeMode === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            onSelectTheme(preset.id);
                            setThemeOpen(false);
                          }}
                          className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border text-left transition-all ${
                            active
                              ? 'border-blue-500 bg-blue-500/10'
                              : 'border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-[12px] font-semibold truncate leading-tight">
                              {preset.label}
                            </div>
                            <div className="text-[10.5px] text-[var(--text-muted)] truncate mt-0.5">
                              {preset.subtitle}
                            </div>
                          </div>
                          <span className="flex items-center -space-x-1 shrink-0">
                            {preset.swatches.map((hex, i) => (
                              <span
                                key={i}
                                style={{ backgroundColor: hex }}
                                className="w-3 h-3 rounded-full border border-black/15"
                              />
                            ))}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </>,
          document.body
        )}

      {/* Trash Popover (Portaled to body so never clipped by Sidebar) */}
      {trashOpen &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[9980]" onClick={() => setTrashOpen(false)} />
            <div className="animate-folio-pop fixed left-3 bottom-14 z-[9990] w-80 max-h-96 flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2.5 border-b border-[var(--border-subtle)]">
                <span className="text-[13px] font-semibold">휴지통 (.trash)</span>
                <button
                  type="button"
                  onClick={() => setTrashOpen(false)}
                  className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
                >
                  <X size={14} />
                </button>
              </div>
              <div className="p-2 border-b border-[var(--border-subtle)]">
                <input
                  type="text"
                  value={trashQuery}
                  onChange={(e) => setTrashQuery(e.target.value)}
                  placeholder="삭제된 페이지 검색..."
                  className="w-full px-2.5 py-1.5 text-[12.5px] rounded-md bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
                {filteredTrash.length === 0 ? (
                  <div className="py-8 text-center text-[12.5px] text-[var(--text-muted)]">
                    휴지통이 비어 있습니다.
                  </div>
                ) : (
                  filteredTrash.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[13px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span>{p.icon || '📄'}</span>
                        <span className="truncate">{p.title || '제목 없음'}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onRestorePage(p)}
                          className="p-1 rounded hover:bg-[var(--bg-active)] text-[var(--text-muted)] hover:text-blue-500"
                          title="복원"
                        >
                          <RotateCcw size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteForever(p.id)}
                          className="p-1 rounded hover:bg-rose-500/15 text-[var(--text-muted)] hover:text-rose-500"
                          title="영구 삭제"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>,
          document.body
        )}

      {/* Portaled Page Context Menu (never clipped by accordion or sidebar!) */}
      {menuPageState &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[9980]"
              onClick={() => setMenuPageState(null)}
            />
            <div
              style={{ top: menuPageState.top, left: menuPageState.left }}
              onClick={(e) => e.stopPropagation()}
              className="animate-folio-pop fixed z-[9990] w-44 py-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xl text-[12.5px]"
            >
              <button
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[var(--bg-hover)]"
                onClick={() => {
                  setRenameText(menuPageState.page.title || '');
                  setRenamingId(menuPageState.page.id);
                  setMenuPageState(null);
                }}
              >
                <Pencil size={13} />
                이름 바꾸기
              </button>
              <button
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[var(--bg-hover)]"
                onClick={() => {
                  onToggleFavorite(menuPageState.page);
                  setMenuPageState(null);
                }}
              >
                <Star
                  size={13}
                  className={menuPageState.page.isFavorite ? 'text-amber-400 fill-amber-400' : ''}
                />
                {menuPageState.page.isFavorite ? '즐겨찾기 해제' : '즐겨찾기에 추가'}
              </button>
              <button
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[var(--bg-hover)]"
                onClick={() => {
                  onDuplicatePage(menuPageState.page);
                  setMenuPageState(null);
                }}
              >
                <Copy size={13} />
                복제
              </button>
              <button
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[var(--bg-hover)]"
                onClick={() => {
                  onExportMarkdown(menuPageState.page);
                  setMenuPageState(null);
                }}
              >
                <Download size={13} />
                마크다운 내보내기
              </button>
              {(childrenMap.get(menuPageState.page.id) || []).length > 0 && (
                <button
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 font-medium"
                  onClick={() => {
                    onConvertPageToFolder(menuPageState.page);
                    setMenuPageState(null);
                  }}
                >
                  <FolderPlus size={13} />
                  실제 폴더로 변환
                </button>
              )}
              {menuPageState.page.parentId && (
                <button
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[var(--bg-hover)]"
                  onClick={() => {
                    onReparentPage(menuPageState.page.id, null);
                    setMenuPageState(null);
                  }}
                >
                  <FolderOpen size={13} />
                  최상위로 이동
                </button>
              )}
              <div className="my-1 border-t border-[var(--border-subtle)]" />
              <button
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-rose-500 hover:bg-rose-500/10"
                onClick={() => {
                  onTrashPage(menuPageState.page);
                  setMenuPageState(null);
                }}
              >
                <Trash2 size={13} />
                휴지통으로 이동
              </button>
            </div>
          </>,
          document.body
        )}

      {/* Fixed-position Folder Context Menu (never clipped by sidebar scroll!) */}
      {folderMenuState && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setFolderMenuState(null)}
          />
          <div
            style={{ top: folderMenuState.top, left: folderMenuState.left }}
            className="fixed z-50 w-44 py-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl text-[12.5px]"
          >
            <button
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[var(--bg-hover)]"
              onClick={() => {
                setExpandedFolders((prev) => ({ ...prev, [folderMenuState.path]: true }));
                setNewFolderName('');
                setAddingFolderParent(folderMenuState.path);
                setFolderMenuState(null);
              }}
            >
              <FolderPlus size={13} />
              하위 폴더 만들기
            </button>
            <button
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[var(--bg-hover)]"
              onClick={() => {
                setExpandedFolders((prev) => ({ ...prev, [folderMenuState.path]: true }));
                onCreatePage(null, 'page', folderMenuState.path);
                setFolderMenuState(null);
              }}
            >
              <Plus size={13} />
              새 페이지 만들기
            </button>
            <button
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[var(--bg-hover)]"
              onClick={() => {
                setExpandedFolders((prev) => ({ ...prev, [folderMenuState.path]: true }));
                onCreatePage(null, 'database', folderMenuState.path);
                setFolderMenuState(null);
              }}
            >
              <Database size={13} />
              새 데이터베이스
            </button>
            {folderMenuState.path.includes('/') && (
              <button
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[var(--bg-hover)] text-blue-600 dark:text-blue-400"
                onClick={() => {
                  const parentDir = folderMenuState.path.slice(0, folderMenuState.path.lastIndexOf('/'));
                  const grandParent = parentDir.includes('/')
                    ? parentDir.slice(0, parentDir.lastIndexOf('/'))
                    : '';
                  onMoveFolder(folderMenuState.path, grandParent);
                  setFolderMenuState(null);
                }}
              >
                <FolderInput size={13} />
                상위 폴더로 꺼내기
              </button>
            )}
            <button
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[var(--bg-hover)]"
              onClick={() => {
                moveFolderOrder(folderMenuState.path, 'up');
                setFolderMenuState(null);
              }}
            >
              <ArrowUp size={13} />
              위로 이동 (앞으로)
            </button>
            <button
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[var(--bg-hover)]"
              onClick={() => {
                moveFolderOrder(folderMenuState.path, 'down');
                setFolderMenuState(null);
              }}
            >
              <ArrowDown size={13} />
              아래로 이동 (뒤로)
            </button>
            <div className="my-1 border-t border-[var(--border-subtle)]" />
            <button
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[var(--bg-hover)]"
              onClick={() => {
                setRenameFolderText(folderMenuState.name);
                setRenamingFolderPath(folderMenuState.path);
                setFolderMenuState(null);
              }}
            >
              <Pencil size={13} />
              폴더 이름 바꾸기
            </button>
            <button
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[var(--bg-hover)]"
              onClick={() => {
                onOpenFolderInExplorer(folderMenuState.path);
                setFolderMenuState(null);
              }}
            >
              <FolderOpen size={13} />
              {window.folio?.platform === 'win32' ? '탐색기에서 열기' : 'Finder에서 열기'}
            </button>
            <div className="my-1 border-t border-[var(--border-subtle)]" />
            <button
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-rose-500 hover:bg-rose-500/10"
              onClick={() => {
                const target = folderMenuState.path;
                setFolderMenuState(null);
                onDeleteFolder(target);
              }}
            >
              <Trash2 size={13} />
              폴더 삭제
            </button>
          </div>
        </>
      )}

      {/* Resize Handle */}
      <div
        onMouseDown={onResizeStart}
        className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-blue-500/40 transition-colors"
      />
    </aside>
  );
};
