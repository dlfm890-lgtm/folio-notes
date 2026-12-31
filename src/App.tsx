import { flushSync } from 'react-dom';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FilePlus2, Database, ArrowUpCircle, ExternalLink, X, Plus, Minimize2, ArrowLeftRight, Search, ChevronDown } from 'lucide-react';
import { AISettings, CloudHydrationStatus, CloudStatus, ItemProps, PageDoc, ThemeMode, UpdateCheckResult, VaultInfo } from './types';
import { DEFAULT_STATUSES, PAGE_TEMPLATES, THEME_PRESETS } from './constants/presets';
import { blocksToMarkdown, markdownToBlocks } from './utils/markdown';
import { useContentZoom } from './utils/useContentZoom';
import { storage } from './utils/storage';
import { Sidebar } from './components/Sidebar';
import { ZoomDialog } from './components/ZoomDialog';
import { TopBar } from './components/TopBar';
import { PageHeader } from './components/PageHeader';
import { BlockEditor } from './components/BlockEditor';
import { DatabaseView } from './components/DatabaseView';
import { MarkdownSourceView } from './components/MarkdownSourceView';
import { CommandPalette } from './components/CommandPalette';
import { AIAssistantPanel } from './components/AIAssistantPanel';
import { DictationBar, DictationCompletePayload } from './components/DictationBar';
import { AISettingsModal } from './components/AISettingsModal';
import { CloudSyncModal } from './components/CloudSyncModal';
import { HistoryModal } from './components/HistoryModal';
import { QuickCaptureModal } from './components/QuickCaptureModal';
import { GuideModal } from './components/GuideModal';
import { AgentBridgeModal } from './components/AgentBridgeModal';
import { OnboardingModal } from './components/OnboardingModal';
import { UpdateModal } from './components/UpdateModal';
import { NewNoteModal, CreateCategorizedNotePayload } from './components/NewNoteModal';
import { FindReplaceBar } from './components/FindReplaceBar';
import { MindMapView } from './components/MindMapView';
import { HomeDashboard } from './components/HomeDashboard';
import { ReaderModeModal } from './components/ReaderModeModal';
import { GlobalTooltip } from './components/GlobalTooltip';
import { TagExplorerModal } from './components/TagExplorerModal';

const UI_FONT_SCALE_KEY = 'folio_ui_font_scale_v1';
const SPLIT_RATIO_KEY = 'folio_split_ratio_v1';
const REDUCE_MOTION_KEY = 'folio_reduce_motion_v1';

const ONBOARDING_STORAGE_KEY = 'folio_onboarding_seen_v1';

function getLocalDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const App: React.FC = () => {
  const [pages, setPages] = useState<PageDoc[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [openTabIds, setOpenTabIds] = useState<string[]>([]);
  const [navHistory, setNavHistory] = useState<string[]>([]);
  const [navIndex, setNavIndex] = useState<number>(-1);
  const [splitPageId, setSplitPageId] = useState<string | null>(null);
  const [activeSplitPane, setActiveSplitPane] = useState<'left' | 'right'>('left');
  const [splitPicker, setSplitPicker] = useState<{ pane: 'left' | 'right'; query: string } | null>(null);
  const [dragOverSplitPane, setDragOverSplitPane] = useState<'left' | 'right' | null>(null);
  const [splitRatio, setSplitRatio] = useState<number>(() => {
    try {
      const saved = parseFloat(localStorage.getItem(SPLIT_RATIO_KEY) || '50');
      if (!Number.isNaN(saved) && saved >= 25 && saved <= 75) return saved;
    } catch {
      // ignore
    }
    return 50;
  });
  const [isResizingSplit, setIsResizingSplit] = useState(false);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [homeOpen, setHomeOpen] = useState(true);
  const [mindMapOpen, setMindMapOpen] = useState(false);
  const [readerOpen, setReaderOpen] = useState(false);
  const [tagExplorer, setTagExplorer] = useState<{ open: boolean; tag: string | null }>({
    open: false,
    tag: null,
  });
  const [uiFontScale, setUiFontScale] = useState<number>(() => {
    try {
      const saved = parseFloat(localStorage.getItem(UI_FONT_SCALE_KEY) || '1');
      if (!Number.isNaN(saved) && saved >= 0.8 && saved <= 1.4) return saved;
    } catch {
      // ignore
    }
    return 1;
  });
  const [reduceMotion, setReduceMotion] = useState<boolean>(() => {
    try {
      return localStorage.getItem(REDUCE_MOTION_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const { scale: contentScale, selectScale: setContentScale, adjustScale: adjustContentScale } = useContentZoom(reduceMotion);
  const [zoomDialogOpen, setZoomDialogOpen] = useState(false);
  const appliedUiScale = useRef<number | null>(null);
  const [vaultInfo, setVaultInfo] = useState<VaultInfo>({
    vaultPath: '',
    vaultName: 'FolioVault',
    theme: 'system',
  });
  const [themeMode, setThemeMode] = useState<ThemeMode>('system');
  const [systemDark, setSystemDark] = useState<boolean>(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches
  );
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(258);
  const [showRawMarkdown, setShowRawMarkdown] = useState(false);
  const [focusEditorTick, setFocusEditorTick] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [dictationOpen, setDictationOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cloudOpen, setCloudOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [newNoteModal, setNewNoteModal] = useState<{ open: boolean; tag?: string; folder?: string }>({
    open: false,
  });
  const [agentBridgeOpen, setAgentBridgeOpen] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);
  const [cloudHydration, setCloudHydration] = useState<CloudHydrationStatus | null>(null);
  const [hydrationBannerDismissed, setHydrationBannerDismissed] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<CloudStatus | null>(null);
  const [aiSettings, setAiSettings] = useState<AISettings>({
    geminiApiKey: '',
    geminiModel: 'gemini-3.5-flash-lite',
    openaiApiKey: '',
    codexMode: 'cli',
    codexModel: '',
    claudeApiKey: '',
    claudeMode: 'api',
    claudeModel: 'claude-sonnet-5-5',
    dictationEngine: 'gemini',
    dictationLanguage: 'ko-KR',
    dictationCleanup: true,
  });
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'failed'>('saved');
  const [toast, setToast] = useState<string | null>(null);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const saveTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const pendingPagesRef = useRef<Map<string, PageDoc>>(new Map());
  const inFlightSavesRef = useRef(new Map<string, Promise<void>>());
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusedBlockIdxRef = useRef<number | null>(null);
  const dictationBaseRef = useRef<{
    pageId: string;
    baseContent: string;
    targetBlockIndex: number | null;
    blockBaseText: string;
    lastContent: string;
  } | null>(null);

  const showToast = useCallback((message: string, durationMs = 2600) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), durationMs);
  }, []);

  const formatIpcError = useCallback((err: any, fallback: string) => {
    const raw = String(err?.message || '').trim();
    if (!raw) return fallback;
    return raw.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/i, '') || fallback;
  }, []);

  const refreshSaveStatus = useCallback(() => {
    const pending = pendingPagesRef.current;
    const active = inFlightSavesRef.current;
    const failed = Array.from(pending.keys()).some(id => !saveTimersRef.current.has(id) && !active.has(id));
    setSaveStatus(failed ? 'failed' : pending.size || active.size ? 'saving' : 'saved');
  }, []);

  const persistPage = useCallback(async (id: string) => {
    const running = inFlightSavesRef.current.get(id);
    if (running) return running;
    const job = (async () => {
      while (pendingPagesRef.current.has(id)) {
        const page = pendingPagesRef.current.get(id)!;
        const saved = await storage.savePage(page);
        const current = pendingPagesRef.current.get(id);
        if (current === page) pendingPagesRef.current.delete(id);
        else if (current) {
          pendingPagesRef.current.set(id, { ...current, filePath: saved.filePath, fileName: saved.fileName });
        }
        setPages(prev => prev.map(p => p.id === id
          ? { ...p, fileName: saved.fileName, filePath: saved.filePath, updatedAt: saved.updatedAt }
          : p));
        if (saveTimersRef.current.has(id)) break;
      }
    })().finally(() => {
      inFlightSavesRef.current.delete(id);
      refreshSaveStatus();
    });
    inFlightSavesRef.current.set(id, job);
    refreshSaveStatus();
    return job;
  }, [refreshSaveStatus]);

  const flushPendingSaves = useCallback(async () => {
    for (const timer of saveTimersRef.current.values()) clearTimeout(timer);
    saveTimersRef.current.clear();
    const results = await Promise.allSettled(Array.from(pendingPagesRef.current.keys(), persistPage));
    if (results.some(r => r.status === 'rejected') || pendingPagesRef.current.size) {
      throw new Error('저장하지 못한 편집이 있습니다. 다시 저장해 주세요.');
    }
  }, [persistPage]);

  const retrySave = useCallback(() => {
    void flushPendingSaves().catch(err => showToast(err.message, 6000));
  }, [flushPendingSaves, showToast]);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!pendingPagesRef.current.size) return;
      event.preventDefault();
      event.returnValue = false;
      retrySave();
      showToast('편집을 저장한 후 창을 다시 닫아 주세요.');
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') retrySave();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [retrySave, showToast]);

  // Load initial vault & pages
  useEffect(() => {
    (async () => {
      try {
        const [info, loaded, loadedFolders, aiCfg, cloud] = await Promise.all([
          storage.getVaultInfo(),
          storage.listPages(),
          storage.listFolders(),
          storage.getAISettings(),
          storage.getCloudStatus(),
        ]);
        setVaultInfo(info);
        setFolders(loadedFolders);
        setAiSettings(aiCfg);
        setCloudStatus(cloud);
        setThemeMode(info.theme || 'system');
        if (typeof info.systemDark === 'boolean') {
          setSystemDark(info.systemDark);
        }
        setPages(loaded);
        const firstActive = loaded.find((p) => !p.isTrashed);
        if (firstActive) setActivePageId(firstActive.id);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Auto-open animated Onboarding Guide on first launch
  useEffect(() => {
    if (loading) return;
    try {
      const seen = localStorage.getItem(ONBOARDING_STORAGE_KEY);
      if (!seen) {
        const t = setTimeout(() => setOnboardingOpen(true), 350);
        return () => clearTimeout(t);
      }
    } catch {
      // ignore storage errors
    }
  }, [loading]);

  // Automatic startup & periodic (every 2h) check for newer GitHub releases
  useEffect(() => {
    if (!storage.isElectron()) return;
    let active = true;
    const runCheck = () => {
      storage
        .checkForUpdates()
        .then((res) => {
          if (active && res && !res.error) {
            setUpdateInfo(res);
            if (res.hasUpdate) {
              setUpdateBannerDismissed(false);
              setUpdateModalOpen(true);
            }
          }
        })
        .catch(() => {});
    };
    const initialTimer = setTimeout(runCheck, 1500);
    const intervalTimer = setInterval(runCheck, 2 * 60 * 60 * 1000);
    return () => {
      active = false;
      clearTimeout(initialTimer);
      clearInterval(intervalTimer);
    };
  }, []);

  const handleCheckUpdate = useCallback(async () => {
    if (checkingUpdate) return;
    if (updateInfo?.hasUpdate) {
      setUpdateModalOpen(true);
      return;
    }
    setCheckingUpdate(true);
    try {
      const res = await storage.checkForUpdates();
      setUpdateInfo(res);
      if (res.error) {
        showToast(`업데이트 확인 실패: ${res.error}`);
      } else if (res.hasUpdate) {
        setUpdateBannerDismissed(false);
        setUpdateModalOpen(true);
      } else {
        showToast(`현재 최신 버전(v${res.currentVersion})을 사용 중입니다.`);
      }
    } finally {
      setCheckingUpdate(false);
    }
  }, [checkingUpdate, updateInfo, showToast]);

  const handlePullCloud = useCallback(async () => {
    try {
      await flushPendingSaves();
      if (cloudStatus?.gitRemote) {
        showToast('GitHub와 안전하게 양방향 동기화 중...');
        const res = await storage.syncGit(cloudStatus.gitRemote, 'sync');
        setPages(res.pages);
        if (res.folders) setFolders(res.folders);
        setActivePageId((curId) => {
          if (curId && res.pages.some((p) => p.id === curId && !p.isTrashed)) return curId;
          return res.pages.find((p) => !p.isTrashed)?.id || null;
        });
        setSyncWarning(res.status === 'partial' ? res.message : null);
        if (res.status !== 'partial') showToast(res.message, res.conflictCopies?.length ? 6500 : 3200);
        return;
      }
      if (cloudStatus && cloudStatus.activeProvider !== 'local') {
        const res = await storage.reloadVault();
        setPages(res.pages);
        setFolders(res.folders);
        setCloudStatus(res.cloudStatus);
        showToast(`클라우드에서 최신 노트 ${res.pages.filter((p) => !p.isTrashed).length}개를 불러왔습니다.`);
        return;
      }
      setCloudOpen(true);
    } catch (err: any) {
      showToast(formatIpcError(err, '클라우드 동기화 실패'), 4800);
      setCloudOpen(true);
    }
  }, [cloudStatus, showToast, formatIpcError, flushPendingSaves]);

  const vaultRefreshRevision = useRef(0);

  // Watch external .md file changes in the Vault folder without clobbering active unsaved typing
  useEffect(() => {
    if (!window.folio?.onVaultChanged) return;
    let subscribed = true;
    const unsubscribe = window.folio.onVaultChanged(async () => {
      const revision = ++vaultRefreshRevision.current;
      try {
        const [reloaded, reloadedFolders] = await Promise.all([
          storage.listPages(),
          storage.listFolders(),
        ]);
        if (!subscribed || revision !== vaultRefreshRevision.current) return;
        setPages((prev) => {
          const prevMap = new Map(prev.map((p) => [p.id, p]));
          const merged = reloaded.map((diskPage) => {
            const pending = pendingPagesRef.current.get(diskPage.id);
            if (pending) return pending;
            if (inFlightSavesRef.current.has(diskPage.id)) {
              return prevMap.get(diskPage.id) || diskPage;
            }
            return diskPage;
          });
          const ids = new Set(merged.map(p => p.id));
          for (const page of pendingPagesRef.current.values()) {
            if (!ids.has(page.id)) merged.push(page);
          }
          return merged;
        });
        setFolders(reloadedFolders);
      } catch (err) {
        console.error('Failed to refresh changed vault files:', err);
      }
    });
    return () => {
      subscribed = false;
      unsubscribe();
    };
  }, []);

  // Listen for background iCloud / OneDrive placeholder download progress
  useEffect(() => {
    if (!window.folio?.onCloudHydrationProgress) return;
    window.folio
      .getCloudHydrationStatus?.()
      .then((st) => {
        if (st && (st.active || st.failed > 0)) setCloudHydration(st);
      })
      .catch(() => {});
    return window.folio.onCloudHydrationProgress((status) => {
      setCloudHydration(status);
      if (status.active || status.failed > 0) {
        setHydrationBannerDismissed(false);
      }
    });
  }, []);

  // Listen for macOS Global Quick Capture shortcut (Option+Shift+N)
  useEffect(() => {
    if (!window.folio?.onOpenQuickCapture) return;
    return window.folio.onOpenQuickCapture(() => {
      setQuickCaptureOpen(true);
    });
  }, []);

  // Track macOS system theme changes
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const activePreset = THEME_PRESETS.find((t) => t.id === themeMode);
  const isDark =
    themeMode === 'system'
      ? systemDark
      : activePreset
      ? activePreset.isDark
      : themeMode === 'dark';

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    if (themeMode === 'light' || themeMode === 'dark' || themeMode === 'system') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', themeMode);
    }
  }, [isDark, themeMode]);

  useEffect(() => {
    document.documentElement.setAttribute('data-reduce-motion', reduceMotion ? 'true' : 'false');
    try {
      localStorage.setItem(REDUCE_MOTION_KEY, String(reduceMotion));
    } catch {
      // ignore
    }
  }, [reduceMotion]);

  useEffect(() => {
    const apply = (scale: number) => {
      appliedUiScale.current = scale;
      document.documentElement.style.setProperty('--folio-ui-inverse', String(1 / scale));
      if (window.folio?.setZoomFactor) window.folio.setZoomFactor(scale);
      else document.documentElement.style.zoom = String(scale);
    };
    const from = appliedUiScale.current;
    if (from === null || reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      apply(uiFontScale);
    }
    let frame = 0;
    if (from !== null && appliedUiScale.current !== uiFontScale) {
      const started = performance.now();
      const draw = (time: number) => {
        const progress = Math.max(0, Math.min(1, (time - started) / 145));
        apply(from + (uiFontScale - from) * (1 - (1 - progress) ** 3));
        if (progress < 1) frame = requestAnimationFrame(draw);
      };
      frame = requestAnimationFrame(draw);
    }
    try { localStorage.setItem(UI_FONT_SCALE_KEY, String(uiFontScale)); } catch { /* Storage unavailable */ }
    return () => cancelAnimationFrame(frame);
  }, [reduceMotion, uiFontScale]);

  const handleSplitResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizingSplit(true);
    const onMove = (ev: MouseEvent) => {
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.min(75, Math.max(25, Math.round(pct * 2) / 2));
      setSplitRatio(clamped);
    };
    const onUp = () => {
      setIsResizingSplit(false);
      setSplitRatio((cur) => {
        try {
          localStorage.setItem(SPLIT_RATIO_KEY, String(cur));
        } catch {
          // ignore
        }
        return cur;
      });
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, []);

  const handleSwapSplitPanes = useCallback(() => {
    if (!splitPageId || !activePageId) return;
    const prevLeft = activePageId;
    const prevRight = splitPageId;
    setActivePageId(prevRight);
    setSplitPageId(prevLeft);
  }, [activePageId, splitPageId]);

  const handleSelectTheme = useCallback((next: ThemeMode) => {
    setThemeMode(next);
    storage.setTheme(next);
  }, []);

  const handleToggleTheme = useCallback(() => {
    const next: ThemeMode = isDark ? 'light' : 'dark';
    handleSelectTheme(next);
  }, [isDark, handleSelectTheme]);

  // Debounced per-page persistence to disk (.md file)
  const scheduleSave = useCallback((pageToSave: PageDoc) => {
    setSaveStatus('saving');
    const existing = saveTimersRef.current.get(pageToSave.id);
    if (existing) clearTimeout(existing);
    pendingPagesRef.current.set(pageToSave.id, pageToSave);

    const timer = setTimeout(() => {
      saveTimersRef.current.delete(pageToSave.id);
      void persistPage(pageToSave.id).catch(err => {
        showToast(formatIpcError(err, '자동 저장 실패'), 6000);
      });
    }, 600);
    saveTimersRef.current.set(pageToSave.id, timer);
    refreshSaveStatus();
  }, [persistPage, refreshSaveStatus, showToast, formatIpcError]);

  const updatePageById = useCallback(
    (pageId: string, patch: Partial<PageDoc>) => {
      setPages((prev) => {
        const oldPage = prev.find((p) => p.id === pageId);
        const oldTitle = oldPage?.title?.trim();
        const newTitle = typeof patch.title === 'string' ? patch.title.trim() : undefined;
        const shouldSyncWikiLinks =
          Boolean(oldTitle) &&
          typeof newTitle === 'string' &&
          newTitle.length > 0 &&
          oldTitle !== newTitle;

        const wikiPattern = shouldSyncWikiLinks
          ? new RegExp(`\\[\\[${oldTitle!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\]\\]`, 'gi')
          : null;

        const next = prev.map((p) => {
          if (p.id === pageId) {
            const updatedPage = { ...p, ...patch, updatedAt: new Date().toISOString() };
            scheduleSave(updatedPage);
            return updatedPage;
          }
          if (wikiPattern && !p.isTrashed && wikiPattern.test(p.content || '')) {
            wikiPattern.lastIndex = 0;
            const synced = {
              ...p,
              content: (p.content || '').replace(wikiPattern, () => `[[${newTitle}]]`),
              updatedAt: new Date().toISOString(),
            };
            scheduleSave(synced);
            return synced;
          }
          return p;
        });
        return next;
      });
    },
    [scheduleSave]
  );

  const handleCreatePage = useCallback(
    async (
      parentId: string | null,
      type: 'page' | 'database' = 'page',
      initialProps?: Partial<ItemProps>,
      folder = ''
    ): Promise<PageDoc> => {
      const nowIso = new Date().toISOString();
      const id = `${type === 'database' ? 'db' : 'pg'}_${Date.now().toString(36)}_${Math.random()
        .toString(36)
        .slice(2, 6)}`;

      const siblingCount = pages.filter((p) => !p.isTrashed && p.parentId === parentId).length;
      const parentPage = parentId ? pages.find((p) => p.id === parentId) : null;
      const isDbChild = parentPage?.type === 'database';

      const newPage: PageDoc = {
        id,
        title: type === 'database' ? '새 데이터베이스' : '',
        icon: type === 'database' ? '🗂️' : isDbChild ? '📌' : null,
        cover: type === 'database' ? 'gradient-aurora' : null,
        parentId,
        folder: folder || parentPage?.folder || '',
        order: siblingCount,
        isFavorite: false,
        isTrashed: false,
        trashedAt: null,
        type,
        dbSchema:
          type === 'database'
            ? {
                activeView: 'board',
                statuses: DEFAULT_STATUSES,
              }
            : undefined,
        props: isDbChild
          ? {
              status: initialProps?.status || parentPage?.dbSchema?.statuses?.[0]?.label || '할 일',
              priority: initialProps?.priority || '보통',
              startDate: initialProps?.startDate,
              dueDate: initialProps?.dueDate || '',
              tags: initialProps?.tags || [],
              done: Boolean(initialProps?.done),
            }
          : undefined,
        content: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const saved = await storage.savePage(newPage);
      setPages((prev) => [...prev, saved]);
      if (!isDbChild) {
        setActivePageId(saved.id);
        setHomeOpen(false);
        setMindMapOpen(false);
        setShowRawMarkdown(false);
      }
      return saved;
    },
    [pages]
  );

  const handleCreateCategorizedNote = useCallback(
    async (payload: CreateCategorizedNotePayload) => {
      const nowIso = new Date().toISOString();
      const id = `${payload.type === 'database' ? 'db' : 'pg'}_${Date.now().toString(36)}_${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      const yamlMeta: Record<string, string> = {};
      if (payload.category) yamlMeta.category = payload.category;
      if (payload.tags.length > 0) yamlMeta.tags = payload.tags.join(', ');

      const newPage: PageDoc = {
        id,
        title: payload.title,
        icon: payload.icon || '📄',
        cover: payload.type === 'database' ? 'gradient-aurora' : null,
        parentId: null,
        folder: payload.folder || '',
        order: pages.length,
        isFavorite: false,
        isTrashed: false,
        trashedAt: null,
        type: payload.type,
        dbSchema:
          payload.type === 'database'
            ? {
                activeView: 'board',
                statuses: DEFAULT_STATUSES,
              }
            : undefined,
        yamlMeta: Object.keys(yamlMeta).length > 0 ? yamlMeta : undefined,
        content: payload.content,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const saved = await storage.savePage(newPage);
      setPages((prev) => [...prev, saved]);
      setActivePageId(saved.id);
      setShowRawMarkdown(false);
      showToast(
        payload.tags.length > 0
          ? `${payload.icon} ${payload.category} 노트를 생성했습니다 (${payload.tags.map((t) => `#${t}`).join(' ')})`
          : `${payload.icon} 새 노트를 생성했습니다.`
      );
    },
    [pages.length, showToast]
  );

  const handleDuplicatePage = useCallback(
    async (source: PageDoc) => {
      const nowIso = new Date().toISOString();
      const dup: PageDoc = {
        ...source,
        id: `${source.type === 'database' ? 'db' : 'pg'}_${Date.now().toString(36)}_${Math.random()
          .toString(36)
          .slice(2, 6)}`,
        title: `${source.title || '제목 없음'} (사본)`,
        filePath: undefined,
        fileName: undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const saved = await storage.savePage(dup);
      setPages((prev) => [...prev, saved]);
      setActivePageId(saved.id);
      showToast('페이지가 복제되었습니다.');
    },
    [showToast]
  );

  const trashInProgress = useRef(new Set<string>());
  const handleTrashPage = useCallback(
    async (page: PageDoc) => {
      if (page.isTrashed || trashInProgress.current.has(page.id)) return false;
      trashInProgress.current.add(page.id);
      try {
        const latestPage = pendingPagesRef.current.get(page.id) ?? page;
        await flushPendingSaves();
        const saved = await storage.savePage({
          ...latestPage,
          isTrashed: true,
          isFavorite: false,
          trashedAt: new Date().toISOString(),
        });
        vaultRefreshRevision.current += 1;
        setPages((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
        setOpenTabIds((prev) => prev.filter((id) => id !== saved.id));
        setSplitPageId((prev) => prev === saved.id ? null : prev);
        showToast('휴지통으로 이동했습니다.');
        return true;
      } catch (err) {
        showToast(formatIpcError(err, '노트를 휴지통으로 옮기지 못했습니다.'), 6000);
        return false;
      } finally {
        trashInProgress.current.delete(page.id);
      }
    },
    [showToast, flushPendingSaves, formatIpcError]
  );

  const handleRestorePage = useCallback(
    async (page: PageDoc) => {
      const restored: PageDoc = {
        ...page,
        isTrashed: false,
        trashedAt: null,
      };
      const saved = await storage.savePage(restored);
      setPages((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
      setActivePageId(saved.id);
      showToast('페이지가 복원되었습니다.');
    },
    [showToast]
  );

  const handleDeleteForever = useCallback(
    async (pageId: string) => {
      await flushPendingSaves();
      if (!await storage.deletePagePermanently(pageId)) {
        showToast('휴지통 파일을 확인할 수 없어 삭제하지 못했습니다.');
        return;
      }
      setPages((prev) => prev.filter((p) => p.id !== pageId));
      showToast('마크다운 파일이 영구 삭제되었습니다.');
    },
    [showToast, flushPendingSaves]
  );

  const documentImportInProgress = useRef(false);
  const handleImportMarkdown = useCallback(async () => {
    if (documentImportInProgress.current) return;
    documentImportInProgress.current = true;
    try {
      const { pages: imported, failures } = await storage.importDocuments();
      if (imported.length > 0) {
        // Discard a disk snapshot that began before the imported pages were saved.
        vaultRefreshRevision.current += 1;
        setPages((prev) => {
          const pagesById = new Map(prev.map((page) => [page.id, page]));
          for (const page of imported) pagesById.set(page.id, page);
          return Array.from(pagesById.values());
        });
        setActivePageId(imported[0].id);
        setHomeOpen(false);
        setMindMapOpen(false);
        setShowRawMarkdown(false);
        setActiveSplitPane('left');
      }
      if (failures.length > 0) {
        const details = failures.map(({ fileName, reason }) => `${fileName}: ${reason}`).join(' · ');
        showToast(`문서 ${imported.length}개를 가져왔습니다. 실패 ${failures.length}개 · ${details}`, 9000);
      } else if (imported.length > 0) {
        showToast(`${imported.length}개의 문서를 마크다운 노트로 불러왔습니다.`);
      }
    } catch (err) {
      showToast(formatIpcError(err, '문서 가져오기 실패'), 9000);
    } finally {
      documentImportInProgress.current = false;
    }
  }, [formatIpcError, showToast]);

  const handleExportMarkdown = useCallback(
    async (page: PageDoc) => {
      const res = await storage.exportMarkdown(page, false);
      if (res) {
        showToast('마크다운(.md) 파일로 내보냈습니다.');
      }
    },
    [showToast]
  );

  const handleCreateFolder = useCallback(
    async (relativePath: string) => {
      try {
        const nextFolders = await storage.createFolder(relativePath);
        setFolders(nextFolders);
        showToast(`폴더 생성됨: /${relativePath}`);
      } catch (err: any) {
        showToast(err?.message || '폴더를 생성할 수 없습니다.');
      }
    },
    [showToast]
  );

  const handleRenameFolder = useCallback(
    async (oldPath: string, newName: string) => {
      try {
        await flushPendingSaves();
        const res = await storage.renameFolder(oldPath, newName);
        setFolders(res.folders);
        setPages(res.pages);
        showToast(`폴더 이름이 "${newName}"(으)로 변경되었습니다.`);
      } catch (err: any) {
        showToast(formatIpcError(err, '폴더 이름을 변경할 수 없습니다.'));
      }
    },
    [showToast, flushPendingSaves, formatIpcError]
  );

  const handleMoveFolder = useCallback(
    async (sourcePath: string, targetParentPath: string) => {
      try {
        await flushPendingSaves();
        const res = await storage.moveFolder(sourcePath, targetParentPath);
        setFolders(res.folders);
        setPages(res.pages);
        showToast(
          targetParentPath
            ? `폴더를 /${targetParentPath} 안으로 이동했습니다.`
            : `폴더를 최상위(루트)로 꺼냈습니다.`
        );
      } catch (err: any) {
        showToast(formatIpcError(err, '폴더를 이동할 수 없습니다.'));
      }
    },
    [showToast, flushPendingSaves, formatIpcError]
  );

  const handleReorderPage = useCallback(
    (sourceId: string, targetId: string, position: 'before' | 'after') => {
      const target = pages.find((p) => p.id === targetId && !p.isTrashed);
      const source = pages.find((p) => p.id === sourceId && !p.isTrashed);
      if (!target || !source) return;
      const newParentId = target.parentId ?? null;
      const siblings = pages
        .filter((p) => !p.isTrashed && (p.parentId ?? null) === newParentId && p.id !== sourceId)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      const targetIdx = siblings.findIndex((p) => p.id === targetId);
      const insertAt = position === 'after' ? targetIdx + 1 : Math.max(0, targetIdx);
      siblings.splice(insertAt, 0, source);
      siblings.forEach((p, idx) => {
        if (p.id === sourceId) {
          updatePageById(p.id, { parentId: newParentId, order: idx });
        } else if ((p.order ?? 0) !== idx) {
          updatePageById(p.id, { order: idx });
        }
      });
    },
    [pages, updatePageById]
  );

  const handleDeleteFolder = useCallback(
    async (relativePath: string) => {
      try {
        await flushPendingSaves();
        const res = await storage.deleteFolder(relativePath);
        setFolders(res.folders);
        setPages(res.pages);
        showToast('폴더가 삭제되었습니다 (내부 노트·첨부파일은 휴지통에 안전 보관됨).');
      } catch (err: any) {
        const cleanMsg = formatIpcError(err, '파일을 휴지통으로 옮기지 못해 폴더 삭제를 취소했습니다.');
        showToast(`⚠️ ${cleanMsg}`, 5500);
        // Browser fallback alert when running outside Electron native dialog
        if (!window.folio) {
          window.alert(`폴더 삭제 취소됨\n\n${cleanMsg}`);
        }
      }
    },
    [showToast, formatIpcError, flushPendingSaves]
  );

  const handleChooseVault = useCallback(async () => {
    await flushPendingSaves();
    const res = await storage.chooseVaultFolder();
    if (!res) return;
    setVaultInfo((prev) => ({
      ...prev,
      vaultPath: res.vaultPath,
      vaultName: res.vaultName,
    }));
    if (res.cloudStatus) {
      setCloudStatus(res.cloudStatus);
    }
    setPages(res.pages);
    if (res.folders) {
      setFolders(res.folders);
    } else {
      storage.listFolders().then(setFolders).catch(() => {});
    }
    const first = res.pages.find((p) => !p.isTrashed);
    setActivePageId(first?.id || null);
    showToast(`보관함 변경됨: ${res.vaultName}`);
  }, [showToast, flushPendingSaves]);

  const handleOpenDailyNote = useCallback(async () => {
    const todayStr = getLocalDateString();
    const dailyTitle = `${todayStr} 오늘의 노트`;
    const existing = pages.find(
      (p) => !p.isTrashed && (p.title === dailyTitle || p.title === todayStr)
    );
    if (existing) {
      setActivePageId(existing.id);
      setShowRawMarkdown(false);
      return;
    }
    const nowIso = new Date().toISOString();
    const dailyTpl = PAGE_TEMPLATES.find((t) => t.id === 'daily');
    const newPage: PageDoc = {
      id: `pg_daily_${todayStr}`,
      title: dailyTitle,
      icon: '☀️',
      cover: null,
      parentId: null,
      order: 0,
      isFavorite: false,
      isTrashed: false,
      trashedAt: null,
      type: 'page',
      content: dailyTpl?.content || '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const saved = await storage.savePage(newPage);
    setPages((prev) => [saved, ...prev]);
    setActivePageId(saved.id);
    setShowRawMarkdown(false);
    showToast(`${todayStr} 데일리 노트를 열었습니다.`);
  }, [pages, showToast]);

  // Keep tabs & navigation history synchronized with activePageId (or right pane in split mode)
  const navigateToPage = useCallback((id: string, recordHistory = true) => {
    if (splitPageId && activeSplitPane === 'right') {
      setSplitPageId(id);
      return;
    }
    setActivePageId(id);
    setHomeOpen(false);
    setMindMapOpen(false);
    setShowRawMarkdown(false);
    setOpenTabIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    if (recordHistory) {
      setNavHistory((prev) => {
        const truncated = prev.slice(0, navIndex + 1);
        if (truncated[truncated.length - 1] === id) return truncated;
        const next = [...truncated, id].slice(-40);
        setNavIndex(next.length - 1);
        return next;
      });
    }
  }, [navIndex, splitPageId, activeSplitPane]);

  const canGoBack = navIndex > 0;
  const canGoForward = navIndex >= 0 && navIndex < navHistory.length - 1;

  const handleGoBack = useCallback(() => {
    if (navIndex <= 0) return;
    const nextIdx = navIndex - 1;
    const targetId = navHistory[nextIdx];
    if (targetId) {
      setNavIndex(nextIdx);
      navigateToPage(targetId, false);
    }
  }, [navIndex, navHistory, navigateToPage]);

  const handleGoForward = useCallback(() => {
    if (navIndex < 0 || navIndex >= navHistory.length - 1) return;
    const nextIdx = navIndex + 1;
    const targetId = navHistory[nextIdx];
    if (targetId) {
      setNavIndex(nextIdx);
      navigateToPage(targetId, false);
    }
  }, [navIndex, navHistory, navigateToPage]);

  const handleCloseTab = useCallback(
    (tabId: string) => {
      setOpenTabIds((prev) => {
        const next = prev.filter((id) => id !== tabId);
        if (activePageId === tabId) {
          const fallback = next[next.length - 1] || pages.find((p) => !p.isTrashed && p.id !== tabId)?.id || null;
          setActivePageId(fallback);
        }
        return next;
      });
    },
    [activePageId, pages]
  );

  const handleToggleSplit = useCallback(() => {
    if (splitPageId) {
      setSplitPageId(null);
      return;
    }
    const candidate =
      openTabIds.find((id) => id !== activePageId) ||
      pages.find((p) => !p.isTrashed && p.id !== activePageId)?.id ||
      activePageId;
    if (candidate) setSplitPageId(candidate);
  }, [splitPageId, openTabIds, activePageId, pages]);

  // Ensure initial activePageId is added to openTabIds & navHistory
  useEffect(() => {
    if (!activePageId) return;
    setOpenTabIds((prev) => (prev.includes(activePageId) ? prev : [...prev, activePageId]));
    setNavHistory((prev) => {
      if (prev.length === 0) {
        setNavIndex(0);
        return [activePageId];
      }
      return prev;
    });
  }, [activePageId]);

  const handleConvertPageToFolder = useCallback(
    async (rootPage: PageDoc) => {
      const folderBase = (rootPage.title || '새 폴더').replace(/[\\/:"*?<>|]/g, '_').trim() || '새 폴더';
      const targetFolder = rootPage.folder ? `${rootPage.folder}/${folderBase}` : folderBase;
      const updatedFolders = await storage.createFolder(targetFolder);
      setFolders(updatedFolders);

      // Collect all descendant pages of rootPage
      const descendantIds = new Set<string>();
      const queue = [rootPage.id];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const p of pages) {
          if (!p.isTrashed && p.parentId === cur && !descendantIds.has(p.id)) {
            descendantIds.add(p.id);
            queue.push(p.id);
          }
        }
      }

      // Move rootPage and all descendants into the new real OS folder
      updatePageById(rootPage.id, { folder: targetFolder, parentId: null });
      for (const p of pages) {
        if (descendantIds.has(p.id)) {
          updatePageById(p.id, {
            folder: targetFolder,
            parentId: p.parentId === rootPage.id ? null : p.parentId,
          });
        }
      }

      showToast(`"${folderBase}"와 하위 ${descendantIds.size}개 노트를 실제 폴더(/${targetFolder})로 변환했습니다.`);
    },
    [pages, updatePageById, showToast]
  );

  const handleBulkMoveToFolder = useCallback(
    (pageIds: string[], folderPath: string) => {
      for (const id of pageIds) {
        updatePageById(id, { folder: folderPath });
      }
      showToast(`${pageIds.length}개 노트를 ${folderPath ? `/${folderPath}` : '루트'} 폴더로 이동했습니다.`);
    },
    [updatePageById, showToast]
  );

  const handleBulkAddTag = useCallback(
    (pageIds: string[], rawTag: string) => {
      const clean = rawTag.replace(/^#/, '').trim();
      if (!clean) return;
      const idSet = new Set(pageIds);
      pages.forEach((p) => {
        if (!idSet.has(p.id) || p.isTrashed) return;
        if ((p.content || '').includes(`#${clean}`)) return;
        const nextContent = p.content.trim() ? `#${clean}\n\n${p.content}` : `#${clean}\n`;
        updatePageById(p.id, { content: nextContent });
      });
      showToast(`${pageIds.length}개 노트에 #${clean} 태그를 추가했습니다.`);
    },
    [pages, updatePageById, showToast]
  );

  const handleBulkFavorite = useCallback(
    (pageIds: string[]) => {
      for (const id of pageIds) {
        updatePageById(id, { isFavorite: true });
      }
      showToast(`${pageIds.length}개 노트를 즐겨찾기에 추가했습니다.`);
    },
    [updatePageById, showToast]
  );

  const handleBulkTrash = useCallback(
    async (pageIds: string[]) => {
      const idSet = new Set(pageIds);
      const targets = pages.filter((p) => idSet.has(p.id) && !p.isTrashed);
      let moved = 0;
      for (const page of targets) {
        if (await handleTrashPage(page)) moved += 1;
      }
      if (moved === targets.length && moved > 1) showToast(`${moved}개 노트를 휴지통으로 이동했습니다.`);
      else if (moved > 0) showToast(`${moved}개를 휴지통으로 이동했고 ${targets.length - moved}개는 이동하지 못했습니다.`, 6000);
    },
    [pages, handleTrashPage, showToast]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.getModifierState('AltGraph')) return;
      const command = e.metaKey || e.ctrlKey;
      if (command && e.shiftKey && !e.altKey && (e.code === 'KeyU' || e.key.toLowerCase() === 'u')) {
        e.preventDefault();
        if (!e.repeat) setZoomDialogOpen(open => !open);
        return;
      }
      if (command && e.altKey) {
        const increase = e.code === 'Equal' || e.code === 'NumpadAdd' || e.key === '+';
        const decrease = e.code === 'Minus' || e.code === 'NumpadSubtract' || e.key === '-';
        const reset = e.code === 'Digit0' || e.code === 'Numpad0' || e.key === '0';
        if (increase || decrease || reset) {
          e.preventDefault();
          setUiFontScale(scale => reset ? 1 : Math.min(1.4, Math.max(0.8,
            Math.round(scale * 100 + (increase ? 5 : -5)) / 100)));
          return;
        }
      }
      if (command && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.code === 'Backslash' || e.key === '\\' || e.key === '|')) {
        e.preventDefault();
        handleToggleSplit();
      } else if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key === '[') {
        e.preventDefault();
        handleGoBack();
      } else if ((e.metaKey || e.ctrlKey) && e.key === ']') {
        e.preventDefault();
        handleGoForward();
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFocusMode((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'w' && openTabIds.length > 1 && activePageId) {
        e.preventDefault();
        handleCloseTab(activePageId);
      } else if ((e.metaKey || e.ctrlKey) && (e.key === '=' || e.key === '+' || e.code === 'NumpadAdd')) {
        e.preventDefault();
        adjustContentScale(0.1);
      } else if ((e.metaKey || e.ctrlKey) && (e.key === '-' || e.code === 'NumpadSubtract')) {
        e.preventDefault();
        adjustContentScale(-0.1);
      } else if ((e.metaKey || e.ctrlKey) && e.key === '0') {
        e.preventDefault();
        setContentScale(1);
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        handleToggleTheme();
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setNewNoteModal((prev) => ({ open: !prev.open }));
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleCreatePage(null, 'page');
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setAiOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setDictationOpen(true);
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        handleOpenDailyNote();
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setAgentBridgeOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        setSettingsOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        const cur = pages.find((p) => p.id === activePageId && !p.isTrashed);
        if (cur) {
          void handlePrintNote(cur);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleToggleTheme,
    handleCreatePage,
    handleOpenDailyNote,
    handleToggleSplit,
    adjustContentScale,
    setContentScale,
    handleGoBack,
    handleGoForward,
    handleCloseTab,
    openTabIds.length,
    pages,
    activePageId,
    showToast,
  ]);

  // Sidebar drag resize
  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = sidebarWidth;
    const onMove = (ev: MouseEvent) => {
      const next = Math.min(420, Math.max(210, startWidth + (ev.clientX - startX)));
      setSidebarWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const activePage = useMemo(
    () => pages.find((p) => p.id === activePageId && !p.isTrashed) || null,
    [pages, activePageId]
  );

  useEffect(() => {
    if (!activePageId || !pages.some(page => page.id === activePageId && page.isTrashed)) return;
    const remaining = pages.filter(page => !page.isTrashed);
    const nextTab = [...openTabIds].reverse().find(id => remaining.some(page => page.id === id));
    setActivePageId(nextTab ?? remaining[0]?.id ?? null);
  }, [activePageId, pages, openTabIds]);

  const parentDatabase = useMemo(() => {
    if (!activePage?.parentId) return null;
    const parent = pages.find((p) => p.id === activePage.parentId && !p.isTrashed);
    return parent?.type === 'database' ? parent : null;
  }, [pages, activePage]);

  async function handlePrintNote(page: PageDoc) {
    try {
      if (await storage.exportPDF(page, pages)) showToast('PDF 파일로 내보냈습니다.');
    } catch (error) {
      showToast('PDF 저장 실패 · ' + (error instanceof Error ? error.message : String(error)));
    }
  }

  const childPages = useMemo(() => {
    if (!activePage) return [];
    return pages
      .filter((p) => !p.isTrashed && p.parentId === activePage.id)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [pages, activePage]);

  const breadcrumbs = useMemo(() => {
    if (!activePage) return [];
    const trail: PageDoc[] = [];
    const map = new Map(pages.map((p) => [p.id, p]));
    let cur: PageDoc | undefined = activePage;
    let guard = 0;
    while (cur && guard < 15) {
      trail.unshift(cur);
      cur = cur.parentId ? map.get(cur.parentId) : undefined;
      guard++;
    }
    return trail;
  }, [pages, activePage]);

  const handleQuickCaptureSubmit = useCallback(
    async (memoText: string) => {
      const now = new Date();
      const todayStr = getLocalDateString(now);
      const timeStr = now.toTimeString().slice(0, 5);
      const dailyTitle = `${todayStr} 오늘의 노트`;
      const entry = `- **${timeStr}** ${memoText}`;

      const existing = pages.find(
        (p) => !p.isTrashed && (p.title === dailyTitle || p.title === todayStr)
      );
      if (existing) {
        const nextContent = existing.content.trimEnd()
          ? `${existing.content.trimEnd()}\n${entry}\n`
          : `${entry}\n`;
        updatePageById(existing.id, { content: nextContent });
        setActivePageId(existing.id);
        setShowRawMarkdown(false);
        showToast('오늘의 노트에 빠른 메모를 저장했습니다.');
        return;
      }

      const nowIso = now.toISOString();
      const dailyTpl = PAGE_TEMPLATES.find((t) => t.id === 'daily');
      const base = (dailyTpl?.content || '').trimEnd();
      const saved = await storage.savePage({
        id: `pg_daily_${todayStr}`,
        title: dailyTitle,
        icon: '☀️',
        cover: null,
        parentId: null,
        order: 0,
        isFavorite: false,
        isTrashed: false,
        trashedAt: null,
        type: 'page',
        content: `${base}\n\n${entry}\n`,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      setPages((prev) => [saved, ...prev]);
      setActivePageId(saved.id);
      setShowRawMarkdown(false);
      showToast('오늘의 노트를 만들고 메모를 저장했습니다.');
    },
    [pages, updatePageById, showToast]
  );

  const handleOpenWikiLink = useCallback(
    async (targetTitle: string) => {
      const clean = targetTitle.trim();
      const match = pages.find(
        (p) => !p.isTrashed && (p.title || '').trim().toLowerCase() === clean.toLowerCase()
      );
      if (match) {
        setActivePageId(match.id);
        setShowRawMarkdown(false);
        return;
      }
      // Create new page if wiki-linked page doesn't exist yet
      const nowIso = new Date().toISOString();
      const created = await storage.savePage({
        id: `pg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        title: clean,
        icon: '📄',
        cover: null,
        parentId: null,
        order: pages.length,
        isFavorite: false,
        isTrashed: false,
        trashedAt: null,
        type: 'page',
        content: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      setPages((prev) => [...prev, created]);
      setActivePageId(created.id);
      setShowRawMarkdown(false);
      showToast(`"${clean}" 새 페이지를 생성했습니다.`);
    },
    [pages, showToast]
  );

  const backlinks = useMemo(() => {
    if (!activePage || !activePage.title?.trim()) return [];
    const target = `[[${activePage.title.trim().toLowerCase()}]]`;
    return pages.filter(
      (p) =>
        !p.isTrashed &&
        p.id !== activePage.id &&
        (p.content || '').toLowerCase().includes(target)
    );
  }, [pages, activePage]);

  const handleDictationStart = useCallback(() => {
    if (!activePage) return;
    setHomeOpen(false);
    setMindMapOpen(false);
    setShowRawMarkdown(false);
    setOpenTabIds(prev => prev.includes(activePage.id) ? prev : [...prev, activePage.id]);
    const blocks = markdownToBlocks(activePage.content);
    const idx = focusedBlockIdxRef.current;
    const targetBlock = idx !== null && idx >= 0 && idx < blocks.length ? blocks[idx] : null;

    dictationBaseRef.current = {
      pageId: activePage.id,
      baseContent: activePage.content.trimEnd(),
      lastContent: activePage.content,
      targetBlockIndex:
        targetBlock && !['image', 'divider', 'table', 'bookmark'].includes(targetBlock.type)
          ? idx
          : null,
      blockBaseText: targetBlock ? targetBlock.content : '',
    };
  }, [activePage]);

  // Apply the next draft only over our own last draft. Keep edits made during a long recording.
  const writeDictation = useCallback((content: string, finalAppend?: string) => {
    const snap = dictationBaseRef.current;
    if (!snap) return;
    const expected = snap.lastContent;
    snap.lastContent = content;
    setPages(prev => prev.map(page => {
      if (page.id !== snap.pageId) return page;
      let next = content;
      if (page.content !== expected) {
        if (!finalAppend) return page;
        next = page.content.trimEnd() + '\n\n' + finalAppend + '\n';
      }
      const updated = { ...page, content: next, updatedAt: new Date().toISOString() };
      scheduleSave(updated);
      return updated;
    }));
  }, [scheduleSave]);

  const handleDictationStreamText = useCallback(
    (fullText: string) => {
      const snap = dictationBaseRef.current;
      if (!snap || !fullText.trim()) return;
      if (snap.targetBlockIndex !== null) {
        const blocks = markdownToBlocks(snap.baseContent);
        const idx = snap.targetBlockIndex;
        if (idx >= 0 && idx < blocks.length) {
          const prefix = snap.blockBaseText.trimEnd();
          const sep = prefix.length > 0 ? ' ' : '';
          blocks[idx] = {
            ...blocks[idx],
            content: `${prefix}${sep}${fullText.trim()}`,
          };
          writeDictation(blocksToMarkdown(blocks));
          return;
        }
      }
      const sep = snap.baseContent.length > 0 ? '\n\n' : '';
      writeDictation(`${snap.baseContent}${sep}${fullText.trim()}\n`);
    },
    [writeDictation]
  );

  const handleDictationComplete = useCallback(
    ({ transcript, attachments, summary }: DictationCompletePayload) => {
      const snap = dictationBaseRef.current;
      if (!snap) return;

      const audioPath = attachments.length > 0;
      const parts = [...attachments];
      if (summary) {
        const quotedLines = summary
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .map((l, i) => (i === 0 ? `> [!NOTE] ✨ 음성 요약 — ${l}` : `> ${l}`))
          .join('\n');
        if (quotedLines) parts.push(quotedLines);
      }
      if (transcript) {
        parts.push(transcript);
      }

      if (parts.length === 0) return;

      const insertedMarkdown = parts.join('\n\n');

      // If only plain text (no audio/summary) and cursor was inside a block, keep inline insertion
      if (!audioPath && !summary && snap.targetBlockIndex !== null) {
        const blocks = markdownToBlocks(snap.baseContent);
        const idx = snap.targetBlockIndex;
        if (idx >= 0 && idx < blocks.length) {
          const prefix = snap.blockBaseText.trimEnd();
          const sep = prefix.length > 0 ? ' ' : '';
          blocks[idx] = {
            ...blocks[idx],
            content: `${prefix}${sep}${transcript}`,
          };
          writeDictation(blocksToMarkdown(blocks), transcript);
          showToast('받아쓰기가 저장되었습니다.');
          return;
        }
      }

      const sep = snap.baseContent.length > 0 ? '\n\n' : '';
      writeDictation(`${snap.baseContent}${sep}${insertedMarkdown}\n`, insertedMarkdown);
      showToast(
        audioPath && summary
          ? '음성 파일 · AI 요약 · 받아쓰기가 노트에 저장되었습니다.'
          : audioPath
          ? '음성 파일과 받아쓰기가 노트에 저장되었습니다.'
          : '받아쓰기가 노트에 저장되었습니다.'
      );
    },
    [writeDictation, showToast]
  );

  const handleDictationCancel = useCallback(() => {
    const snap = dictationBaseRef.current;
    if (!snap) return;
    writeDictation(snap.baseContent ? `${snap.baseContent}\n` : '');
    dictationBaseRef.current = null;
  }, [writeDictation]);

  const handleAppendMarkdownToActive = useCallback(
    (snippet: string) => {
      if (!activePage || !snippet.trim()) return;
      const sep = activePage.content.trim().length > 0 ? '\n\n' : '';
      updatePageById(activePage.id, {
        content: `${activePage.content.trimEnd()}${sep}${snippet.trim()}\n`,
      });
      showToast('현재 페이지에 내용이 추가되었습니다.');
    },
    [activePage, updatePageById, showToast]
  );

  const handleSaveAISettings = useCallback(
    async (patch: Partial<AISettings>) => {
      const saved = await storage.saveAISettings(patch);
      setAiSettings(saved);
      showToast('AI 및 받아쓰기 설정이 저장되었습니다.');
    },
    [showToast]
  );

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[var(--bg-primary)] text-[var(--text-muted)] text-[14px]">
        보관함을 불러오는 중...
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <div
        style={{
          width: sidebarOpen && !focusMode ? sidebarWidth : 0,
          opacity: sidebarOpen && !focusMode ? 1 : 0,
        }}
        inert={!sidebarOpen || focusMode}
        className="folio-sidebar-shell shrink-0 h-full overflow-hidden"
      >
        <Sidebar
          pages={pages}
          folders={folders}
          activePageId={activePageId}
          vaultInfo={vaultInfo}
          cloudStatus={cloudStatus}
          width={sidebarWidth}
          isDark={isDark}
          themeMode={themeMode}
          onResizeStart={handleResizeStart}
          onSelectPage={(id) => navigateToPage(id)}
          onOpenDailyNote={handleOpenDailyNote}
          onOpenHome={() => setHomeOpen(true)}
          homeActive={homeOpen}
          onOpenQuickCapture={() => setQuickCaptureOpen(true)}
          onOpenCloudSync={() => setCloudOpen(true)}
          onPullCloud={handlePullCloud}
          onOpenGuide={() => setGuideOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenAgentBridge={() => setAgentBridgeOpen(true)}
          updateInfo={updateInfo}
          checkingUpdate={checkingUpdate}
          onCheckUpdate={handleCheckUpdate}
          onCreateFolder={handleCreateFolder}
          onRenameFolder={handleRenameFolder}
          onMoveFolder={handleMoveFolder}
          onDeleteFolder={handleDeleteFolder}
          onOpenFolderInExplorer={(rel) => storage.openFolderInExplorer(rel)}
          onMovePageToFolder={(pageId, folderPath) => {
            updatePageById(pageId, { folder: folderPath });
            showToast(`페이지를 /${folderPath} 폴더로 이동했습니다.`);
          }}
          onCreatePage={(parentId, type, folder) => {
            handleCreatePage(parentId, type, undefined, folder);
          }}
          onOpenNewNote={(opts) => setNewNoteModal({ open: true, tag: opts?.tag, folder: opts?.folder })}
          onRenamePage={(pageId, newTitle) => updatePageById(pageId, { title: newTitle })}
          onDuplicatePage={handleDuplicatePage}
          onToggleFavorite={(page) =>
            updatePageById(page.id, { isFavorite: !page.isFavorite })
          }
          onTrashPage={handleTrashPage}
          onRestorePage={handleRestorePage}
          onDeleteForever={handleDeleteForever}
          onReparentPage={(pageId, newParentId) =>
            updatePageById(pageId, { parentId: newParentId })
          }
          onConvertPageToFolder={handleConvertPageToFolder}
          onReorderPage={handleReorderPage}
          onBulkMoveToFolder={handleBulkMoveToFolder}
          onBulkAddTag={handleBulkAddTag}
          onBulkFavorite={handleBulkFavorite}
          onBulkTrash={handleBulkTrash}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenTagExplorer={(tag) => setTagExplorer({ open: true, tag: tag ?? null })}
          onImportMarkdown={handleImportMarkdown}
          onExportMarkdown={handleExportMarkdown}
          onChooseVault={handleChooseVault}
          onOpenVaultInFinder={() => storage.openInFinder()}
          uiFontScale={uiFontScale}
          onOpenZoom={() => setZoomDialogOpen(true)}
          onSelectTheme={handleSelectTheme}
        />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {focusMode && (
          <header className="app-no-drag relative z-30 flex h-11 shrink-0 items-center gap-2 px-3">
            <div aria-hidden="true" className="app-drag h-full flex-1" />
            <button type="button" onClick={() => setZoomDialogOpen(true)}
              className="app-no-drag rounded-lg px-2.5 py-1.5 text-xs hover:bg-[var(--bg-hover)]">화면 설정</button>
            <button
              type="button"
              onClick={() => setFocusMode(false)}
              aria-label="집중 모드 해제"
              className="app-no-drag flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Minimize2 size={13} />
              집중 모드 해제
            </button>
          </header>
        )}
        {cloudHydration && !hydrationBannerDismissed && (cloudHydration.active || cloudHydration.failed > 0) && (
          <div
            className={`flex items-center justify-between gap-3 px-4 py-2 text-white text-[12.5px] shrink-0 ${
              cloudHydration.active ? 'bg-blue-600' : 'bg-amber-600'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {cloudHydration.active ? (
                <>
                  <span className="inline-block w-3.5 h-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin shrink-0" />
                  <span className="truncate">
                    <strong>
                      클라우드 노트 내려받는 중 ({cloudHydration.completed + cloudHydration.failed}/{cloudHydration.total})
                    </strong>
                    {cloudHydration.currentFile ? ` · ${cloudHydration.currentFile}` : ''} — 이미 PC에 저장된 노트는 지금 바로 열 수 있습니다.
                  </span>
                </>
              ) : (
                <span className="truncate">
                  <strong>클라우드 노트 {cloudHydration.failed}개 다운로드 대기 중</strong>
                  {cloudHydration.failedFiles?.length > 0
                    ? ` (${cloudHydration.failedFiles.slice(0, 2).map((f) => f.title).join(', ')}${
                        cloudHydration.failedFiles.length > 2 ? ` 외 ${cloudHydration.failedFiles.length - 2}개` : ''
                      })`
                    : ''}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!cloudHydration.active && cloudHydration.failed > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    window.folio?.retryCloudHydration?.();
                  }}
                  className="px-2.5 py-1 rounded-md bg-white text-amber-800 hover:bg-amber-50 font-semibold text-[12px]"
                >
                  다시 시도
                </button>
              )}
              <button
                type="button"
                onClick={() => setHydrationBannerDismissed(true)}
                className="p-1 rounded hover:bg-white/15"
                title="닫기"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}
        {updateInfo?.hasUpdate && !updateBannerDismissed && (
          <div className="flex items-center justify-between gap-3 px-4 py-2 bg-emerald-600 text-white text-[12.5px] shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <ArrowUpCircle size={15} className="shrink-0" />
              <span className="truncate">
                <strong>Folio v{updateInfo.latestVersion}</strong> 새 버전이 GitHub에 출시되었습니다! (현재 v{updateInfo.currentVersion})
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => storage.openExternal(updateInfo.releaseUrl)}
                className="px-2.5 py-1 rounded-md bg-white text-emerald-700 hover:bg-emerald-50 font-semibold text-[12px] flex items-center gap-1"
              >
                GitHub에서 업데이트
                <ExternalLink size={12} />
              </button>
              <button
                type="button"
                onClick={() => setUpdateBannerDismissed(true)}
                className="p-1 rounded hover:bg-white/15"
                title="닫기"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}
        {!focusMode && (
          <TopBar
            sidebarOpen={sidebarOpen}
            onToggleSidebar={() => setSidebarOpen((v) => !v)}
            canGoBack={canGoBack}
            canGoForward={canGoForward}
            onGoBack={handleGoBack}
            onGoForward={handleGoForward}
            splitOpen={Boolean(splitPageId)}
            onToggleSplit={handleToggleSplit}
            focusMode={focusMode}
            onToggleFocusMode={() => setFocusMode((v) => !v)}
            onOpenFind={() => setFindOpen((v) => !v)}
            mindMapOpen={mindMapOpen}
            onToggleMindMap={() => {
              setHomeOpen(false);
              setShowRawMarkdown(false);
              setMindMapOpen((v) => !v);
            }}
            onOpenReaderMode={() => setReaderOpen(true)}
            uiFontScale={uiFontScale}
            onOpenZoom={() => setZoomDialogOpen(true)}
            reduceMotion={reduceMotion}
            onToggleReduceMotion={() => setReduceMotion((v) => !v)}
            page={activePage}
            breadcrumbs={breadcrumbs}
            onSelectPage={(id) => navigateToPage(id)}
            saveStatus={saveStatus}
            showRawMarkdown={showRawMarkdown}
            onToggleRawMarkdown={() => setShowRawMarkdown((v) => !v)}
            dictationOpen={dictationOpen}
            onToggleDictation={() => setDictationOpen(true)}
            aiOpen={aiOpen}
            onToggleAI={() => setAiOpen((v) => !v)}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenHistory={() => setHistoryOpen(true)}
            onExportPDF={async () => {
              if (!activePage) return;
              await handlePrintNote(activePage);
            }}
            onUpdatePageStyle={(patch) => activePage && updatePageById(activePage.id, patch)}
            onToggleFavorite={() =>
              activePage &&
              updatePageById(activePage.id, { isFavorite: !activePage.isFavorite })
            }
            onExportMarkdown={() => activePage && handleExportMarkdown(activePage)}
            onOpenInFinder={() => storage.openInFinder(activePage?.filePath)}
            onTrashPage={() => activePage && handleTrashPage(activePage)}
          />
        )}

        {syncWarning && !cloudOpen && (
          <div role="status" className="shrink-0 mx-3 my-1 rounded-xl border border-amber-500/40 bg-[var(--bg-sidebar)] px-4 py-3 text-[13px] shadow-xl">
            <div className="flex items-start gap-3">
              <p className="max-h-[28vh] flex-1 overflow-auto whitespace-pre-line break-words">{syncWarning}</p>
              <button type="button" className="shrink-0 underline" onClick={() => setSyncWarning(null)}>닫기</button>
            </div>
          </div>
        )}
        {/* Multi-Tab Bar (shown when 2+ tabs are open) */}
        {!focusMode && openTabIds.length > 1 && (
          <div className="flex items-center gap-1 px-2.5 py-1 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/70 overflow-x-auto shrink-0 text-[12px]">
            {openTabIds.map((tabId) => {
              const tabPage = pages.find((p) => p.id === tabId && !p.isTrashed);
              if (!tabPage) return null;
              const isCurrent = tabId === activePageId;
              return (
                <div
                  key={`tab-${tabId}`}
                  onClick={() => navigateToPage(tabId)}
                  className={`group flex items-center gap-1.5 px-2.5 py-1 rounded-md cursor-pointer max-w-[180px] shrink-0 transition-colors ${
                    isCurrent
                      ? 'bg-[var(--bg-primary)] text-[var(--text-primary)] font-medium shadow-sm border border-[var(--border-subtle)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="text-[12px] shrink-0">{tabPage.icon || '📄'}</span>
                  <span className="truncate">{tabPage.title || '제목 없음'}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCloseTab(tabId);
                    }}
                    className="p-0.5 rounded hover:bg-[var(--bg-active)] opacity-60 hover:opacity-100 shrink-0"
                    title="탭 닫기"
                  >
                    <X size={11} />
                  </button>
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => setNewNoteModal({ open: true })}
              className="p-1 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] shrink-0"
              title="새 탭으로 노트 만들기"
            >
              <Plus size={13} />
            </button>
          </div>
        )}

        <div ref={splitContainerRef} className={`flex-1 flex min-h-0 overflow-hidden relative ${isResizingSplit ? 'select-none cursor-col-resize' : ''}`}>
        <main
          onMouseDown={() => splitPageId && setActiveSplitPane('left')}
          onDragOver={(e) => {
            if (splitPageId && e.dataTransfer.types.includes('application/x-folio-page-id')) {
              e.preventDefault();
              setDragOverSplitPane('left');
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setDragOverSplitPane((cur) => (cur === 'left' ? null : cur));
            }
          }}
          onDrop={(e) => {
            const droppedId = e.dataTransfer.getData('application/x-folio-page-id');
            if (splitPageId && droppedId) {
              e.preventDefault();
              setActiveSplitPane('left');
              setActivePageId(droppedId);
              setHomeOpen(false);
              setMindMapOpen(false);
              setDragOverSplitPane(null);
            }
          }}
          style={splitPageId ? { width: `${splitRatio}%`, flex: 'none' } : undefined}
          className={`relative flex flex-col min-w-0 overflow-hidden ${splitPageId ? '' : 'flex-1'} ${
            splitPageId && activeSplitPane === 'left' ? 'border-t-2 border-t-blue-500' : splitPageId ? 'border-t-2 border-t-transparent' : ''
          }`}
        >
          {dragOverSplitPane === 'left' && (
            <div className="pointer-events-none absolute inset-2 z-40 rounded-2xl border-2 border-dashed border-blue-500 bg-blue-500/10 backdrop-blur-[2px] flex items-center justify-center">
              <div className="px-4 py-2 rounded-xl bg-blue-600 text-white text-[13px] font-semibold shadow-lg">
                여기에 놓아 왼쪽 창에 열기
              </div>
            </div>
          )}
          {/* Symmetrical Left Pane Header with Searchable Switcher (shown only in Split View) */}
          {splitPageId && activePage && (
            <div className="relative h-9 px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/55 flex items-center justify-between gap-2 shrink-0 text-[12px]">
              <button
                type="button"
                onClick={() => {
                  setActiveSplitPane('left');
                  setSplitPicker((cur) =>
                    cur?.pane === 'left' ? null : { pane: 'left', query: '' }
                  );
                }}
                className="flex items-center gap-1.5 min-w-0 flex-1 py-1 px-1.5 -ml-1.5 rounded-md hover:bg-[var(--bg-hover)] text-left"
                data-tip="클릭하여 노트 검색/전환 (사이드바에서 드래그도 가능)"
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
                    activeSplitPane === 'left' ? 'bg-blue-500' : 'bg-[var(--text-muted)]/35'
                  }`}
                />
                <span className="shrink-0">{activePage.icon || '📄'}</span>
                <span className="font-medium truncate flex-1">{activePage.title || '제목 없음'}</span>
                <ChevronDown size={12} className="text-[var(--text-muted)] shrink-0" />
              </button>
              <span className="text-[10.5px] text-[var(--text-muted)] tabular-nums shrink-0">
                {Math.round(splitRatio)}%
              </span>

              {splitPicker?.pane === 'left' && (() => {
                const q = splitPicker.query.trim().toLowerCase();
                const matches = pages
                  .filter((p) => !p.isTrashed)
                  .filter(
                    (p) =>
                      !q ||
                      (p.title || '').toLowerCase().includes(q) ||
                      (p.folder || '').toLowerCase().includes(q) ||
                      (p.props?.tags || []).some((t) => t.toLowerCase().includes(q))
                  )
                  .slice(0, 25);
                return (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setSplitPicker(null)} />
                    <div className="animate-folio-pop absolute left-2 top-10 z-50 w-72 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl overflow-hidden">
                      <div className="p-2 border-b border-[var(--border-subtle)] flex items-center gap-1.5">
                        <Search size={13} className="text-[var(--text-muted)] shrink-0" />
                        <input
                          type="text"
                          autoFocus
                          value={splitPicker.query}
                          onChange={(e) => setSplitPicker({ pane: 'left', query: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && matches[0]) {
                              setActivePageId(matches[0].id);
                              setSplitPicker(null);
                            } else if (e.key === 'Escape') {
                              setSplitPicker(null);
                            }
                          }}
                          placeholder="노트 제목 · 폴더 · 태그 검색..."
                          className="w-full bg-transparent outline-none text-[12px]"
                        />
                      </div>
                      <div className="max-h-64 overflow-y-auto p-1 space-y-0.5">
                        {matches.length === 0 ? (
                          <div className="py-5 text-center text-[11.5px] text-[var(--text-muted)]">
                            일치하는 노트가 없습니다
                          </div>
                        ) : (
                          matches.map((p) => (
                            <button
                              key={`lp-pick-${p.id}`}
                              type="button"
                              onClick={() => {
                                setActivePageId(p.id);
                                setSplitPicker(null);
                              }}
                              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-[12.5px] ${
                                p.id === activePage.id
                                  ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 font-medium'
                                  : 'hover:bg-[var(--bg-hover)]'
                              }`}
                            >
                              <span className="shrink-0">{p.icon || '📄'}</span>
                              <span className="truncate flex-1">{p.title || '제목 없음'}</span>
                              {p.folder && (
                                <span className="text-[10px] text-[var(--text-muted)] truncate max-w-[70px]">
                                  {p.folder}
                                </span>
                              )}
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          )}

          <div
            key={homeOpen ? 'view-home' : mindMapOpen ? `view-mm-${activePage?.id}` : showRawMarkdown ? `view-md-${activePage?.id}` : `view-page-${activePage?.id || 'empty'}`}
            data-document-viewport
            className="flex-1 overflow-y-auto overflow-x-hidden min-w-0 animate-folio-fade-up"
          >
          {homeOpen ? (
            <HomeDashboard
              pages={pages}
              onTrashPage={(page) => void handleTrashPage(page)}
              onSelectPage={(id) => navigateToPage(id)}
              onOpenNewNote={() => setNewNoteModal({ open: true })}
              onImportDocuments={handleImportMarkdown}
              onOpenDailyNote={() => {
                setHomeOpen(false);
                handleOpenDailyNote();
              }}
            />
          ) : !activePage ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6">
              <div className="text-5xl mb-4">✨</div>
              <h2 className="text-xl font-semibold mb-1.5">열려 있는 페이지가 없습니다</h2>
              <p className="text-[14px] text-[var(--text-muted)] mb-6">
                새 마크다운 페이지나 데이터베이스를 만들어 기록을 시작해 보세요.
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleCreatePage(null, 'page')}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[13.5px] font-medium"
                >
                  <FilePlus2 size={15} />새 페이지 만들기
                </button>
                <button
                  type="button"
                  onClick={() => handleCreatePage(null, 'database')}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[13.5px] font-medium"
                >
                  <Database size={15} />새 데이터베이스
                </button>
              </div>
            </div>
          ) : mindMapOpen ? (
            <MindMapView
              page={activePage}
              aiSettings={aiSettings}
              onExitMindMap={() => setMindMapOpen(false)}
              onAppendOutlineToPage={handleAppendMarkdownToActive}
            />
          ) : showRawMarkdown ? (
            <div className="folio-document-zoom">
              <MarkdownSourceView
                page={activePage}
                onChangeContent={(content) => updatePageById(activePage.id, { content })}
              />
            </div>
          ) : (
            <div className="min-w-0">
              <PageHeader
                page={activePage}
                onTrash={() => void handleTrashPage(activePage)}
                parentDatabase={parentDatabase}
                folders={folders}
                compact={Boolean(splitPageId)}
                onUpdatePage={(patch) => updatePageById(activePage.id, patch)}
                onEnterTitle={() => setFocusEditorTick((t) => t + 1)}
              />

              {activePage.type === 'database' ? (
                <DatabaseView
                  database={activePage}
                  items={childPages}
                  onUpdateDatabase={(patch) => updatePageById(activePage.id, patch)}
                  onCreateItem={(initialProps) =>
                    handleCreatePage(activePage.id, 'page', initialProps)
                  }
                  onUpdateItem={(itemId, patch) => updatePageById(itemId, patch)}
                  onTrashItem={handleTrashPage}
                  onOpenFullPage={(itemId) => {
                    setActivePageId(itemId);
                    setShowRawMarkdown(false);
                  }}
                />
              ) : (
                <div className="folio-document-zoom">
                  <BlockEditor
                    key={activePage.id}
                    pageId={activePage.id}
                    markdown={activePage.content}
                    allPages={pages}
                    childPages={childPages}
                    backlinks={backlinks}
                    fontStyle={activePage.fontStyle}
                    fullWidth={activePage.fullWidth}
                    compact={Boolean(splitPageId)}
                    focusTrigger={focusEditorTick}
                    onChangeMarkdown={(content) => updatePageById(activePage.id, { content })}
                    onCreateSubpage={() => handleCreatePage(activePage.id, 'page')}
                    onSelectPage={(id) => {
                      setActivePageId(id);
                      setShowRawMarkdown(false);
                    }}
                    onOpenWikiLink={handleOpenWikiLink}
                    onStartDictation={() => setDictationOpen(true)}
                    onOpenAI={() => setAiOpen(true)}
                    onFocusBlockChange={(blkIdx) => {
                      focusedBlockIdxRef.current = blkIdx;
                    }}
                  />
                </div>
              )}
            </div>
          )}
          </div>
        </main>

        {/* Draggable Split Resizer Handle (Double-click to reset 50:50) */}
        {splitPageId && (
          <div
            onMouseDown={handleSplitResizeStart}
            onDoubleClick={() => {
              setSplitRatio(50);
              try {
                localStorage.setItem(SPLIT_RATIO_KEY, '50');
              } catch {
                // ignore
              }
            }}
            className="group relative w-2 -mx-1 z-20 cursor-col-resize flex items-center justify-center shrink-0 select-none"
            title="드래그하여 좌우 비율 조절 · 더블클릭으로 50:50 초기화"
          >
            <div
              className={`h-full transition-all ${
                isResizingSplit
                  ? 'w-[2px] bg-blue-500'
                  : 'w-[1px] bg-[var(--border-subtle)] group-hover:w-[2px] group-hover:bg-blue-500/80'
              }`}
            />
            <div
              className={`absolute top-1/2 -translate-y-1/2 w-1.5 h-9 rounded-full transition-all ${
                isResizingSplit
                  ? 'bg-blue-500 scale-y-110'
                  : 'bg-[var(--border-subtle)] group-hover:bg-blue-500'
              }`}
            />
            {isResizingSplit && (
              <div className="absolute top-12 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10.5px] font-semibold shadow-lg whitespace-nowrap tabular-nums">
                {Math.round(splitRatio)}% : {Math.round(100 - splitRatio)}%
              </div>
            )}
          </div>
        )}

        {/* Secondary Split View Pane */}
        {splitPageId && (() => {
          const splitPage = pages.find((p) => p.id === splitPageId && !p.isTrashed);
          if (!splitPage) return null;
          const splitChildren = pages
            .filter((p) => !p.isTrashed && p.parentId === splitPage.id)
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
          return (
            <aside
              onMouseDown={() => setActiveSplitPane('right')}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes('application/x-folio-page-id')) {
                  e.preventDefault();
                  setDragOverSplitPane('right');
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDragOverSplitPane((cur) => (cur === 'right' ? null : cur));
                }
              }}
              onDrop={(e) => {
                const droppedId = e.dataTransfer.getData('application/x-folio-page-id');
                if (droppedId) {
                  e.preventDefault();
                  setActiveSplitPane('right');
                  setSplitPageId(droppedId);
                  setDragOverSplitPane(null);
                }
              }}
              className={`relative animate-folio-slide-right flex-1 min-w-0 bg-[var(--bg-primary)] flex flex-col overflow-hidden ${
                activeSplitPane === 'right' ? 'border-t-2 border-t-blue-500' : 'border-t-2 border-t-transparent'
              }`}
            >
              {dragOverSplitPane === 'right' && (
                <div className="pointer-events-none absolute inset-2 z-40 rounded-2xl border-2 border-dashed border-blue-500 bg-blue-500/10 backdrop-blur-[2px] flex items-center justify-center">
                  <div className="px-4 py-2 rounded-xl bg-blue-600 text-white text-[13px] font-semibold shadow-lg">
                    여기에 놓아 오른쪽 창에 열기
                  </div>
                </div>
              )}
              <div className="relative h-9 px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/55 flex items-center justify-between gap-1.5 shrink-0 text-[12px]">
                <button
                  type="button"
                  onClick={() => {
                    setActiveSplitPane('right');
                    setSplitPicker((cur) =>
                      cur?.pane === 'right' ? null : { pane: 'right', query: '' }
                    );
                  }}
                  className="flex items-center gap-1.5 min-w-0 flex-1 py-1 px-1.5 -ml-1.5 rounded-md hover:bg-[var(--bg-hover)] text-left"
                  data-tip="클릭하여 노트 검색/전환 (사이드바에서 드래그도 가능)"
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
                      activeSplitPane === 'right' ? 'bg-blue-500' : 'bg-[var(--text-muted)]/35'
                    }`}
                  />
                  <span className="shrink-0">{splitPage.icon || '📄'}</span>
                  <span className="font-medium truncate flex-1">{splitPage.title || '제목 없음'}</span>
                  <ChevronDown size={12} className="text-[var(--text-muted)] shrink-0" />
                </button>
                <span className="text-[10.5px] text-[var(--text-muted)] tabular-nums shrink-0 mr-0.5">
                  {Math.round(100 - splitRatio)}%
                </span>
                <button
                  type="button"
                  onClick={handleSwapSplitPanes}
                  className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                  data-tip="좌우 노트 위치 바꾸기"
                >
                  <ArrowLeftRight size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSplitPageId(null);
                    setActiveSplitPane('left');
                    setSplitPicker(null);
                  }}
                  className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-rose-500 shrink-0"
                  data-tip="분할 보기 닫기"
                >
                  <X size={13} />
                </button>

                {splitPicker?.pane === 'right' && (() => {
                  const q = splitPicker.query.trim().toLowerCase();
                  const matches = pages
                    .filter((p) => !p.isTrashed)
                    .filter(
                      (p) =>
                        !q ||
                        (p.title || '').toLowerCase().includes(q) ||
                        (p.folder || '').toLowerCase().includes(q) ||
                        (p.props?.tags || []).some((t) => t.toLowerCase().includes(q))
                    )
                    .slice(0, 25);
                  return (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setSplitPicker(null)} />
                      <div className="animate-folio-pop absolute left-2 top-10 z-50 w-72 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl overflow-hidden">
                        <div className="p-2 border-b border-[var(--border-subtle)] flex items-center gap-1.5">
                          <Search size={13} className="text-[var(--text-muted)] shrink-0" />
                          <input
                            type="text"
                            autoFocus
                            value={splitPicker.query}
                            onChange={(e) => setSplitPicker({ pane: 'right', query: e.target.value })}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && matches[0]) {
                                setSplitPageId(matches[0].id);
                                setSplitPicker(null);
                              } else if (e.key === 'Escape') {
                                setSplitPicker(null);
                              }
                            }}
                            placeholder="노트 제목 · 폴더 · 태그 검색..."
                            className="w-full bg-transparent outline-none text-[12px]"
                          />
                        </div>
                        <div className="max-h-64 overflow-y-auto p-1 space-y-0.5">
                          {matches.length === 0 ? (
                            <div className="py-5 text-center text-[11.5px] text-[var(--text-muted)]">
                              일치하는 노트가 없습니다
                            </div>
                          ) : (
                            matches.map((p) => (
                              <button
                                key={`rp-pick-${p.id}`}
                                type="button"
                                onClick={() => {
                                  setSplitPageId(p.id);
                                  setSplitPicker(null);
                                }}
                                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-[12.5px] ${
                                  p.id === splitPage.id
                                    ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 font-medium'
                                    : 'hover:bg-[var(--bg-hover)]'
                                }`}
                              >
                                <span className="shrink-0">{p.icon || '📄'}</span>
                                <span className="truncate flex-1">{p.title || '제목 없음'}</span>
                                {p.folder && (
                                  <span className="text-[10px] text-[var(--text-muted)] truncate max-w-[70px]">
                                    {p.folder}
                                  </span>
                                )}
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
              <div
            key={homeOpen ? 'view-home' : mindMapOpen ? `view-mm-${activePage?.id}` : showRawMarkdown ? `view-md-${activePage?.id}` : `view-page-${activePage?.id || 'empty'}`}
                data-document-viewport
                className="flex-1 overflow-y-auto overflow-x-hidden min-w-0 animate-folio-fade-up"
              >
                <PageHeader
                  page={splitPage}
                  onTrash={() => void handleTrashPage(splitPage)}
                  parentDatabase={null}
                  folders={folders}
                  compact
                  onUpdatePage={(patch) => updatePageById(splitPage.id, patch)}
                />
                {splitPage.type === 'database' ? (
                  <DatabaseView
                    database={splitPage}
                    items={splitChildren}
                    onUpdateDatabase={(patch) => updatePageById(splitPage.id, patch)}
                    onCreateItem={(initialProps) =>
                      handleCreatePage(splitPage.id, 'page', initialProps)
                    }
                    onUpdateItem={(itemId, patch) => updatePageById(itemId, patch)}
                    onTrashItem={handleTrashPage}
                    onOpenFullPage={(itemId) => setSplitPageId(itemId)}
                  />
                ) : (
                  <div className="folio-document-zoom">
                    <BlockEditor
                      pageId={splitPage.id}
                      markdown={splitPage.content}
                      allPages={pages}
                      childPages={splitChildren}
                      fontStyle={splitPage.fontStyle}
                      compact
                      onChangeMarkdown={(content) => updatePageById(splitPage.id, { content })}
                      onCreateSubpage={() => handleCreatePage(splitPage.id, 'page')}
                      onSelectPage={(id) => setSplitPageId(id)}
                      onOpenWikiLink={handleOpenWikiLink}
                      onStartDictation={() => setDictationOpen(true)}
                      onOpenAI={() => setAiOpen(true)}
                    />
                  </div>
                )}
              </div>
            </aside>
          );
        })()}
        </div>
      </div>

      <ZoomDialog open={zoomDialogOpen} appZoom={uiFontScale} contentZoom={contentScale}
        onAppZoom={setUiFontScale}
        onContentZoom={(value, immediate) => setContentScale(value, undefined, immediate)}
        onClose={() => setZoomDialogOpen(false)} />

      {/* In-Page Find & Replace Bar (Cmd+F) */}
      <FindReplaceBar
        open={findOpen}
        content={activePage?.content || ''}
        onClose={() => setFindOpen(false)}
        onReplaceContent={(nextContent, count) => {
          if (!activePage) return;
          updatePageById(activePage.id, { content: nextContent });
          showToast(`${count}개의 일치 항목을 바꿨습니다.`);
        }}
      />

      {/* Right AI Assistant Drawer (Gemini & Codex) */}
      <AIAssistantPanel
        open={aiOpen}
        page={activePage}
        allPages={pages}
        settings={aiSettings}
        onClose={() => setAiOpen(false)}
        onOpenSettings={() => setSettingsOpen(true)}
        onAppendToPage={handleAppendMarkdownToActive}
        onReplacePageContent={(md) => {
          if (!activePage) return;
          updatePageById(activePage.id, { content: md });
          showToast('페이지 본문이 AI 결과로 교체되었습니다.');
        }}
      />

      {/* Floating Voice Dictation Bar */}
      <DictationBar
        open={dictationOpen}
        settings={aiSettings}
        pageTitle={activePage?.title}
        onClose={() => {
          dictationBaseRef.current = null;
          setDictationOpen(false);
        }}
        onStreamStart={handleDictationStart}
        onStreamText={handleDictationStreamText}
        onStreamComplete={result => flushSync(() => handleDictationComplete(result))}
        flushSaves={flushPendingSaves}
        onStreamCancel={handleDictationCancel}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* AI & Dictation Settings Modal */}
      <AISettingsModal
        open={settingsOpen}
        settings={aiSettings}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveAISettings}
      />

      {/* Cloud Sync Modal (Google Drive, iCloud, GitHub) */}
      <CloudSyncModal
        beforeSync={flushPendingSaves}
        open={cloudOpen}
        onClose={() => setCloudOpen(false)}
        onVaultSwitched={(res) => {
          setVaultInfo((prev) => ({
            ...prev,
            vaultPath: res.vaultPath,
            vaultName: res.vaultName,
          }));
          setCloudStatus(res.cloudStatus);
          setPages(res.pages);
          if (res.folders) {
            setFolders(res.folders);
          } else {
            storage.listFolders().then(setFolders).catch(() => {});
          }
          const first = res.pages.find((p) => !p.isTrashed);
          setActivePageId(first?.id || null);
          showToast('클라우드 동기화 보관함으로 전환되었습니다.');
        }}
        onGitSynced={(reloadedPages, msg, reloadedFolders, status) => {
          setPages(reloadedPages);
          if (reloadedFolders) setFolders(reloadedFolders);
          setActivePageId((curId) => {
            if (curId && reloadedPages.some((p) => p.id === curId && !p.isTrashed)) {
              return curId;
            }
            const first = reloadedPages.find((p) => !p.isTrashed);
            return first?.id || null;
          });
          setSyncWarning(status === 'partial' ? msg : null);
          if (status !== 'partial') showToast(msg);
        }}
        onChooseCustomFolder={handleChooseVault}
      />

      {/* Version History Modal */}
      <HistoryModal
        open={historyOpen}
        page={activePage}
        onClose={() => setHistoryOpen(false)}
        onRestoreContent={(md) => {
          if (!activePage) return;
          updatePageById(activePage.id, { content: md });
          showToast('선택한 버전으로 복원했습니다.');
        }}
        onExtractAsNewNote={async (title, md) => {
          const created = await handleCreatePage(null, 'page', undefined, activePage?.folder || '');
          updatePageById(created.id, { title, content: md, icon: activePage?.icon || '🌿' });
          showToast(`Git 커밋에서 "${title}" 노트를 새로 꺼냈습니다.`);
        }}
      />

      {/* Global Quick Capture Modal */}
      <QuickCaptureModal
        open={quickCaptureOpen}
        onClose={() => setQuickCaptureOpen(false)}
        onSubmitToDaily={handleQuickCaptureSubmit}
      />

      {/* In-App User & API Setup Guide Modal */}
      <GuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        onOpenAISettings={() => setSettingsOpen(true)}
        onOpenCloudSync={() => setCloudOpen(true)}
        onOpenOnboarding={() => setOnboardingOpen(true)}
      />

      {/* Animated Startup Onboarding Guide Modal */}
      <OnboardingModal
        open={onboardingOpen}
        onClose={(dontShowAgain) => {
          setOnboardingOpen(false);
          if (dontShowAgain) {
            try {
              localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
            } catch {
              // ignore
            }
          }
        }}
        onOpenAISettings={() => setSettingsOpen(true)}
        onOpenAgentBridge={() => setAgentBridgeOpen(true)}
        onOpenCloudSync={() => setCloudOpen(true)}
      />

      {/* Automatic Update Available Popup Modal */}
      <UpdateModal
        open={updateModalOpen}
        updateInfo={updateInfo}
        onClose={() => setUpdateModalOpen(false)}
      />

      {/* Categorized New Note & Custom Note Types Modal */}
      <NewNoteModal
        open={newNoteModal.open}
        folders={folders}
        initialTag={newNoteModal.tag}
        initialFolder={newNoteModal.folder}
        onClose={() => setNewNoteModal({ open: false })}
        onCreate={(payload) => {
          setHomeOpen(false);
          setMindMapOpen(false);
          handleCreateCategorizedNote(payload);
        }}
      />

      {/* Sermon / Presentation Large-Text Reader Mode */}
      <ReaderModeModal
        open={readerOpen}
        page={activePage}
        onClose={() => setReaderOpen(false)}
      />

      {/* External AI Agent & Calendar (.ics) Bridge Modal */}
      <AgentBridgeModal
        open={agentBridgeOpen}
        pages={pages}
        onClose={() => setAgentBridgeOpen(false)}
        onToast={showToast}
      />

      {/* Cmd+K Command Palette */}
      <CommandPalette
        open={searchOpen}
        pages={pages}
        isDark={isDark}
        onClose={() => setSearchOpen(false)}
        onSelectPage={(id) => {
          setActivePageId(id);
          setShowRawMarkdown(false);
        }}
        onCreatePage={(type) => handleCreatePage(null, type)}
        onToggleTheme={handleToggleTheme}
        onImportMarkdown={handleImportMarkdown}
        onChooseVault={handleChooseVault}
        onStartDictation={() => setDictationOpen(true)}
        onOpenAI={() => setAiOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {saveStatus === 'failed' && (
        <div role="alert" className="fixed bottom-5 left-5 z-[100] rounded-xl bg-red-700 text-white px-4 py-3 text-sm">
          저장 실패 · 편집 내용이 메모리에 남아 있습니다.
          <button className="ml-3 underline" onClick={retrySave}>다시 저장</button>
        </div>
      )}
      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-[min(34rem,calc(100vw-2.5rem))] max-h-[35vh] overflow-auto break-words px-4 py-2.5 rounded-xl bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 text-[13px] font-medium shadow-2xl">
          {toast}
        </div>
      )}
      {/* Dedicated 2-Column Tag Explorer Modal */}
      <TagExplorerModal
        open={tagExplorer.open}
        pages={pages}
        initialTag={tagExplorer.tag}
        onClose={() => setTagExplorer((cur) => ({ ...cur, open: false }))}
        onSelectPage={(id) => navigateToPage(id)}
        onCreateNoteWithTag={(tag) => setNewNoteModal({ open: true, tag })}
      />

      {/* Global Viewport-Clamped Apple Frosted Tooltip */}
      <GlobalTooltip />
    </div>
  );
};

export default App;
