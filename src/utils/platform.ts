export function isWindowsPlatform(): boolean {
  if (typeof window !== 'undefined' && window.folio?.platform) {
    return window.folio.platform === 'win32';
  }
  if (typeof navigator !== 'undefined') {
    return /Win/i.test(navigator.platform || navigator.userAgent);
  }
  return false;
}

/**
 * Formats macOS-style shortcut labels (⌘K, ⌘⇧T, ⌥⇧N, Cmd+J, etc.)
 * into native Windows labels (Ctrl+K, Ctrl+Shift+T, Alt+Shift+N, Ctrl+J) on Windows.
 */
export function fmtShortcut(label: string): string {
  if (!isWindowsPlatform()) return label;
  return label
    .replace(/⌘⇧/g, 'Ctrl+Shift+')
    .replace(/⌥⇧/g, 'Alt+Shift+')
    .replace(/⌘↵/g, 'Ctrl+Enter')
    .replace(/⌘/g, 'Ctrl+')
    .replace(/⌥/g, 'Alt+')
    .replace(/⇧/g, 'Shift+')
    .replace(/Cmd\+/g, 'Ctrl+')
    .replace(/Option\+/g, 'Alt+');
}
