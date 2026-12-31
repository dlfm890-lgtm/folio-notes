export type PageType = 'page' | 'database';
export type PageFontStyle = 'sans' | 'serif' | 'mono';

export type DatabaseViewType = 'table' | 'board' | 'calendar' | 'gallery' | 'gantt';

export type StatusColor = 'gray' | 'blue' | 'amber' | 'emerald' | 'rose' | 'purple';

export type CustomFieldType = 'text' | 'number' | 'url';

export interface CustomFieldDef {
  id: string;
  name: string;
  type: CustomFieldType;
}

export interface StatusOption {
  id: string;
  label: string;
  color: StatusColor;
}

export interface DatabaseSchema {
  activeView: DatabaseViewType;
  statuses: StatusOption[];
  customFields?: CustomFieldDef[];
}

export interface ItemProps {
  status: string;
  priority: '높음' | '보통' | '낮음';
  startDate?: string;
  dueDate: string; // YYYY-MM-DD or ''
  tags: string[];
  done: boolean;
  custom?: Record<string, string>;
}

export interface PageDoc {
  id: string;
  title: string;
  icon: string | null;
  cover: string | null; // preset key like 'gradient-aurora' or asset relative path '_assets/...' or data URL
  parentId: string | null;
  order: number;
  isFavorite: boolean;
  isTrashed: boolean;
  trashedAt?: string | null;
  type: PageType;
  fontStyle?: PageFontStyle;
  fullWidth?: boolean;
  dbSchema?: DatabaseSchema;
  props?: ItemProps;
  yamlMeta?: Record<string, string>; // Universal top-level custom YAML frontmatter properties
  folder?: string;                   // Relative OS subfolder path inside vault (e.g. "AI/Wiki")
  content: string; // Raw Markdown body
  filePath?: string;
  fileName?: string;
  createdAt: string;
  updatedAt: string;
}

export type BlockType =
  | 'paragraph'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bullet'
  | 'numbered'
  | 'todo'
  | 'toggle'
  | 'callout'
  | 'quote'
  | 'code'
  | 'table'
  | 'bookmark'
  | 'divider'
  | 'image'
  | 'audio'
  | 'pdf';

export interface Block {
  id: string;
  type: BlockType;
  content: string;
  indent?: number;         // Outliner nesting level (0..6) for bullet/numbered/todo
  collapsed?: boolean;     // Outliner subtree fold state
  checked?: boolean;       // todo
  language?: string;       // code
  calloutIcon?: string;    // callout
  toggleBody?: string;     // toggle details content
  isOpen?: boolean;        // toggle UI state
  imageUrl?: string;       // image relative path or URL
  caption?: string;        // image alt/caption
  audioUrl?: string;       // audio relative path or URL
  audioTitle?: string;     // audio label
  pdfUrl?: string;         // pdf preview block
  pdfTitle?: string;       // pdf label
  columnWidths?: number[];
  rows?: string[][];       // table rows (first row = header)
  bookmarkUrl?: string;    // bookmark URL
  bookmarkTitle?: string;  // bookmark title
}

export type ThemeMode =
  | 'light'
  | 'dark'
  | 'system'
  | 'spring'
  | 'summer'
  | 'autumn'
  | 'winter'
  | 'sunny'
  | 'rainy'
  | 'cloudy'
  | 'night';

export interface VaultInfo {
  vaultPath: string;
  vaultName: string;
  theme: ThemeMode;
  systemDark?: boolean;
  appVersion?: string;
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  releaseName: string;
  releaseNotes: string;
  publishedAt: string | null;
  downloadUrl: string;
  error?: string;
}

export interface AgentBridgeStatus {
  enabled: boolean;
  running: boolean;
  port: number;
  baseUrl: string;
  allowWrites: boolean;
  calendarFeedActive: boolean;
  credentialPath: string;
  mcpScriptPath: string;
  nodePath?: string;
  vaultPath: string;
}

export interface ExternalAgentStatus {
  id: 'antigravity' | 'codex' | 'claude' | 'cursor' | 'muse';
  name: string;
  configPath: string;
  detected: boolean;
  connected: boolean;
}

export type AIProvider = 'gemini' | 'codex' | 'claude';
export type DictationEngine = 'gemini' | 'openai' | 'browser';
export type DictationLanguage = 'ko-KR' | 'en-US' | 'auto';

export interface AISettings {
  geminiApiKey: string;
  geminiModel: string;
  openaiApiKey: string;
  codexMode: 'cli' | 'api';
  codexModel: string;
  claudeApiKey: string;
  claudeMode: 'cli' | 'api';
  claudeModel: string;
  dictationEngine: DictationEngine;
  dictationLanguage: DictationLanguage;
  dictationCleanup: boolean;
  detected?: {
    codexPath: string | null;
    geminiCliPath: string | null;
    claudePath: string | null;
    hasEnvGeminiKey: boolean;
    hasEnvOpenAIKey: boolean;
    hasEnvClaudeKey: boolean;
  };
}

export interface AIRunPayload {
  provider: AIProvider;
  prompt: string;
  context?: string;
  pageTitle?: string;
  model?: string;
}

export interface AIRunResult {
  text: string;
  modelUsed: string;
  provider: AIProvider;
}

export interface TranscribePayload {
  base64Audio: string;
  mimeType: string;
  language: DictationLanguage;
  engine?: DictationEngine;
  cleanup?: boolean;
  previousText?: string;
  mode?: 'live' | 'final';
  speakers?: boolean;
  contextTitle?: string;
}

export interface TranscribeResult {
  speakerCount?: number;
  text: string;
  engine: string;
}

export interface GoogleDriveEntry {
  account: string;
  rootPath: string;
  vaultTargetPath: string;
  existingNoteCount?: number;
  pendingCloudCount?: number;
}

export interface CloudDriveEntry {
  rootPath: string;
  vaultTargetPath: string;
  existingNoteCount?: number;
  pendingCloudCount?: number;
}

export interface CloudStatus {
  activeProvider: 'google' | 'icloud' | 'onedrive' | 'local';
  currentVaultPath: string;
  vaultFolderName?: string;
  pendingCloudCount?: number;
  googleDrives: GoogleDriveEntry[];
  icloud: CloudDriveEntry | null;
  onedrive?: CloudDriveEntry | null;
  localDefault: string;
  gitAvailable: boolean;
  gitRemote: string;
  lastGitSyncAt: string | null;
}

export interface HistorySnapshot {
  id: string;
  createdAt: string;
  size: number;
  preview: string;
  content: string;
}

export interface GitCommitItem {
  hash: string;
  parents: string[];
  shortHash: string;
  author: string;
  date: string;
  refs: string[];
  subject: string;
}

export interface GitHistoryResult {
  isGitRepo: boolean;
  currentBranch: string;
  branches: string[];
  relPath?: string;
  commits: GitCommitItem[];
}

export interface ReaderSpeechSettings {
  voice: number;
  speed: number;
  pitch: number;
  range: number;
}

export interface SupertonicStatus {
  ready: boolean;
  downloading: boolean;
  receivedBytes: number;
  downloadBytes: number;
}

export interface FolioBridge {
  getSupertonicStatus?: () => Promise<SupertonicStatus>;
  installSupertonic?: (accepted: boolean) => Promise<SupertonicStatus>;
  synthesizeReaderSpeech?: (input: ReaderSpeechSettings & { text: string; engine?: 'pulip' | 'supertonic' }) => Promise<Float32Array>;
  stopReaderSpeech?: () => Promise<void>;
  isElectron: boolean;
  platform?: string;
  getVaultInfo: () => Promise<VaultInfo>;
  chooseVaultFolder: () => Promise<{
    vaultPath: string;
    vaultName: string;
    cloudStatus?: CloudStatus;
    pages: PageDoc[];
    folders?: string[];
  } | null>;
  openInFinder: (filePath?: string) => Promise<boolean>;
  listPages: () => Promise<PageDoc[]>;
  listFolders: () => Promise<string[]>;
  createFolder: (relativePath: string) => Promise<string[]>;
  renameFolder: (payload: { oldPath: string; newName: string }) => Promise<{
    folders: string[];
    pages: PageDoc[];
  }>;
  moveFolder: (payload: { sourcePath: string; targetParentPath: string }) => Promise<{
    folders: string[];
    pages: PageDoc[];
  }>;
  deleteFolder: (relativePath: string) => Promise<{
    folders: string[];
    pages: PageDoc[];
  }>;
  openFolderInExplorer: (relativePath?: string) => Promise<boolean>;
  savePage: (page: PageDoc) => Promise<PageDoc>;
  deletePagePermanently: (pageId: string) => Promise<boolean>;
  saveImageBuffer: (payload: { base64: string; ext: string; originalName: string }) => Promise<{ relativePath: string; url: string }>;
  saveAudioBuffer: (payload: { base64: string; ext: string; label?: string }) => Promise<{ relativePath: string; url: string }>;
  pickImage: () => Promise<{ relativePath: string; url: string } | null>;
  importMarkdown: () => Promise<PageDoc[]>;
  importDocuments: () => Promise<{ pages: PageDoc[]; failures: { fileName: string; reason: string }[] }>;
  openAsset: (relPath: string) => Promise<boolean>;
  aiRefineDocument: (payload: {
    relPath: string;
    currentContent?: string;
    fileName?: string;
  }) => Promise<{ ok: boolean; markdown: string; method: string }>;
  exportMarkdown: (payload: { page: PageDoc; includeFrontmatter: boolean }) => Promise<string | false>;
  setTheme: (theme: ThemeMode) => Promise<boolean>;
  getAISettings: () => Promise<AISettings>;
  saveAISettings: (settings: Partial<AISettings>) => Promise<AISettings>;
  runAI: (payload: AIRunPayload) => Promise<AIRunResult>;
  transcribeAudio: (payload: TranscribePayload) => Promise<TranscribeResult>;
  testAI: (payload: { provider: AIProvider; tempSettings?: Partial<AISettings> }) => Promise<{
    ok: boolean;
    provider: AIProvider;
    modelUsed: string;
    ms: number;
  }>;
  openExternal: (url: string) => Promise<boolean>;
  copyText: (text: string) => Promise<boolean>;
  setWindowPreset: (preset: 'compact' | 'default' | 'wide' | 'maximize') => Promise<boolean>;
  setZoomFactor?: (factor: number) => void;
  getCloudStatus: () => Promise<CloudStatus>;
  setCloudFolderName: (folderName: string) => Promise<CloudStatus>;
  connectCloudDrive: (payload: { targetPath: string; copyExisting?: boolean }) => Promise<{
    vaultPath: string;
    vaultName: string;
    cloudStatus: CloudStatus;
    pages: PageDoc[];
    folders?: string[];
    loadedExistingCount?: number;
  }>;
  syncGit: (payload: { remoteUrl?: string; mode?: 'sync' | 'pull' }) => Promise<{
    ok: boolean;
    message: string;
    status: 'complete' | 'partial' | 'pull' | 'local';
    conflictCopies?: string[];
    lastGitSyncAt: string | null;
    pages: PageDoc[];
    folders?: string[];
  }>;
  reloadVault: () => Promise<{
    pages: PageDoc[];
    folders: string[];
    cloudStatus: CloudStatus;
  }>;
  getCloudHydrationStatus?: () => Promise<CloudHydrationStatus>;
  retryCloudHydration?: () => Promise<CloudHydrationStatus>;
  checkForUpdates: () => Promise<UpdateCheckResult>;
  getAgentBridgeStatus: () => Promise<AgentBridgeStatus>;
  setAgentBridgeEnabled: (enabled: boolean) => Promise<AgentBridgeStatus>;
  setAgentBridgeWriteAccess: (enabled: boolean) => Promise<AgentBridgeStatus>;
  revokeCalendarFeed: () => Promise<AgentBridgeStatus>;
  getExternalAgents: () => Promise<ExternalAgentStatus[]>;
  connectExternalAgent: (agentId: string) => Promise<{
    bridgeStatus: AgentBridgeStatus;
    agents: ExternalAgentStatus[];
    connectedName: string;
  }>;
  disconnectExternalAgent: (agentId: string) => Promise<{
    agents: ExternalAgentStatus[];
    disconnectedName: string;
  }>;
  connectAllExternalAgents: () => Promise<{
    bridgeStatus: AgentBridgeStatus;
    agents: ExternalAgentStatus[];
    connectedNames: string[];
  }>;
  testAgentBridge: () => Promise<{
    ok: boolean;
    bridgeStatus: AgentBridgeStatus;
    version: string;
    pageCount: number;
    scheduleCount: number;
  }>;
  exportMcpConfigFile: () => Promise<string | false>;
  openAppleShortcuts: () => Promise<boolean>;
  exportScheduleICS: () => Promise<string | false>;
  copyCalendarFeed: () => Promise<boolean>;
  listHistory: (pageId: string) => Promise<HistorySnapshot[]>;
  saveHistoryNow: (page: PageDoc) => Promise<boolean>;
  listGitHistory: (pageId: string) => Promise<GitHistoryResult>;
  readGitCommit: (payload: {
    pageId: string;
    commitHash: string;
  }) => Promise<{ commitHash: string; title: string; content: string; raw: string }>;
  exportPDF: (payload: { title: string }) => Promise<string | false>;
  onVaultChanged?: (callback: () => void) => () => void;
  onCloudHydrationProgress?: (callback: (status: CloudHydrationStatus) => void) => () => void;
  onOpenQuickCapture?: (callback: () => void) => () => void;
}

export interface CloudHydrationStatus {
  active: boolean;
  total: number;
  completed: number;
  failed: number;
  currentFile: string;
  failedFiles: Array<{ filePath: string; title: string; folder?: string; error: string }>;
}

declare global {
  interface Window {
    folio?: FolioBridge;
  }
}
