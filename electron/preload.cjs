const { contextBridge, ipcRenderer, webFrame } = require('electron');

contextBridge.exposeInMainWorld('folio', {
  isElectron: true,
  platform: process.platform,
  setZoomFactor: (factor) => {
    const safe = Math.min(1.5, Math.max(0.75, Number(factor) || 1));
    webFrame.setZoomFactor(safe);
  },
  getSupertonicStatus: () => ipcRenderer.invoke('reader:supertonicStatus'),
  installSupertonic: (accepted) => ipcRenderer.invoke('reader:installSupertonic', accepted),
  synthesizeReaderSpeech: (input) => ipcRenderer.invoke('reader:synthesize', input),
  stopReaderSpeech: () => ipcRenderer.invoke('reader:stop'),
  getVaultInfo: () => ipcRenderer.invoke('vault:getInfo'),
  chooseVaultFolder: () => ipcRenderer.invoke('vault:chooseFolder'),
  openInFinder: (filePath) => ipcRenderer.invoke('vault:openInFinder', filePath),
  listPages: () => ipcRenderer.invoke('vault:listPages'),
  listFolders: () => ipcRenderer.invoke('vault:listFolders'),
  createFolder: (relativePath) => ipcRenderer.invoke('vault:createFolder', relativePath),
  renameFolder: (payload) => ipcRenderer.invoke('vault:renameFolder', payload),
  moveFolder: (payload) => ipcRenderer.invoke('vault:moveFolder', payload),
  deleteFolder: (relativePath) => ipcRenderer.invoke('vault:deleteFolder', relativePath),
  openFolderInExplorer: (relativePath) => ipcRenderer.invoke('vault:openFolderInExplorer', relativePath),
  savePage: (page) => ipcRenderer.invoke('vault:savePage', page),
  deletePagePermanently: (pageId) => ipcRenderer.invoke('vault:deletePagePermanently', pageId),
  saveImageBuffer: (payload) => ipcRenderer.invoke('vault:saveImageBuffer', payload),
  saveAudioBuffer: (payload) => ipcRenderer.invoke('vault:saveAudioBuffer', payload),
  pickImage: () => ipcRenderer.invoke('vault:pickImage'),
  importMarkdown: () => ipcRenderer.invoke('vault:importMarkdown'),
  importDocuments: () => ipcRenderer.invoke('vault:importDocuments'),
  openAsset: (relPath) => ipcRenderer.invoke('vault:openAsset', relPath),
  aiRefineDocument: (payload) => ipcRenderer.invoke('vault:aiRefineDocument', payload),
  exportMarkdown: (payload) => ipcRenderer.invoke('vault:exportMarkdown', payload),
  setTheme: (theme) => ipcRenderer.invoke('app:setTheme', theme),
  // AI & Voice Dictation
  getAISettings: () => ipcRenderer.invoke('ai:getSettings'),
  saveAISettings: (settings) => ipcRenderer.invoke('ai:saveSettings', settings),
  runAI: (payload) => ipcRenderer.invoke('ai:run', payload),
  transcribeAudio: (payload) => ipcRenderer.invoke('ai:transcribe', payload),
  testAI: (payload) => ipcRenderer.invoke('ai:test', payload),
  openExternal: (url) => ipcRenderer.invoke('app:openExternal', url),
  copyText: (text) => ipcRenderer.invoke('app:copyText', text),
  setWindowPreset: (preset) => ipcRenderer.invoke('app:setWindowPreset', preset),
  // Cloud Sync, History, PDF, Quick Capture
  getCloudStatus: () => ipcRenderer.invoke('cloud:getStatus'),
  setCloudFolderName: (folderName) => ipcRenderer.invoke('cloud:setFolderName', folderName),
  connectCloudDrive: (payload) => ipcRenderer.invoke('cloud:connectDrive', payload),
  syncGit: (payload) => ipcRenderer.invoke('cloud:syncGit', payload),
  reloadVault: () => ipcRenderer.invoke('vault:reload'),
  getCloudHydrationStatus: () => ipcRenderer.invoke('vault:getCloudHydrationStatus'),
  retryCloudHydration: () => ipcRenderer.invoke('vault:retryCloudHydration'),
  listHistory: (pageId) => ipcRenderer.invoke('history:list', pageId),
  saveHistoryNow: (page) => ipcRenderer.invoke('history:saveNow', page),
  listGitHistory: (pageId) => ipcRenderer.invoke('history:listGit', pageId),
  readGitCommit: (payload) => ipcRenderer.invoke('history:readGitCommit', payload),
  exportPDF: (payload) => ipcRenderer.invoke('vault:exportPDF', payload),
  // Updates & External Agent / Calendar Bridge
  checkForUpdates: () => ipcRenderer.invoke('app:checkUpdate'),
  getAgentBridgeStatus: () => ipcRenderer.invoke('bridge:getStatus'),
  setAgentBridgeEnabled: (enabled) => ipcRenderer.invoke('bridge:setEnabled', enabled),
  setAgentBridgeWriteAccess: (enabled) => ipcRenderer.invoke('bridge:setWriteAccess', enabled),
  revokeCalendarFeed: () => ipcRenderer.invoke('bridge:revokeCalendarFeed'),
  getExternalAgents: () => ipcRenderer.invoke('bridge:getAgents'),
  connectExternalAgent: (agentId) => ipcRenderer.invoke('bridge:connectAgent', { agentId }),
  disconnectExternalAgent: (agentId) => ipcRenderer.invoke('bridge:disconnectAgent', { agentId }),
  connectAllExternalAgents: () => ipcRenderer.invoke('bridge:connectAllDetected'),
  testAgentBridge: () => ipcRenderer.invoke('bridge:testConnection'),
  exportMcpConfigFile: () => ipcRenderer.invoke('bridge:exportMcpFile'),
  openAppleShortcuts: () => ipcRenderer.invoke('bridge:openShortcuts'),
  exportScheduleICS: () => ipcRenderer.invoke('schedule:exportICS'),
  copyCalendarFeed: () => ipcRenderer.invoke('bridge:copyCalendarFeed'),
  onVaultChanged: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('vault:changed', listener);
    return () => ipcRenderer.removeListener('vault:changed', listener);
  },
  onCloudHydrationProgress: (callback) => {
    const listener = (_e, status) => callback(status);
    ipcRenderer.on('vault:cloudHydrationProgress', listener);
    return () => ipcRenderer.removeListener('vault:cloudHydrationProgress', listener);
  },
  onOpenQuickCapture: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('app:openQuickCapture', listener);
    return () => ipcRenderer.removeListener('app:openQuickCapture', listener);
  },
});
