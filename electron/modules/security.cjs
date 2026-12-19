const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { safeStorage } = require('electron');

const SECRET_AI_KEYS = ['geminiApiKey', 'openaiApiKey', 'claudeApiKey'];
const MASK_SENTINEL = '••••••••';

const SAFE_OPEN_ASSET_EXTS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.bmp',
  '.wav',
  '.mp3',
  '.m4a',
  '.ogg',
  '.webm',
  '.mp4',
  '.mov',
  '.txt',
  '.md',
  '.csv',
  '.hwpx',
  '.hwp',
  '.docx',
  '.xlsx',
  '.pptx',
]);

/**
 * Resolve real canonical path even when leaf segments do not exist on disk yet.
 * Prevents symlink-escape attacks where a symlink inside the vault points outside.
 */
function resolveCanonicalWithAncestors(inputPath) {
  const abs = path.resolve(inputPath);
  const missingTail = [];
  let cur = abs;

  while (!fs.existsSync(cur)) {
    const parent = path.dirname(cur);
    if (parent === cur) break;
    missingTail.unshift(path.basename(cur));
    cur = parent;
  }

  const realBase = fs.existsSync(cur) ? fs.realpathSync(cur) : cur;
  return missingTail.length > 0 ? path.join(realBase, ...missingTail) : realBase;
}

/**
 * Strict canonical + realpath boundary check to prevent both `..` and symlink
 * Path Traversal attacks when any file path comes from renderer IPC or custom protocols.
 */
function isPathInsideVault(targetPath, vaultPath) {
  if (!targetPath || !vaultPath || typeof targetPath !== 'string' || typeof vaultPath !== 'string') {
    return false;
  }
  try {
    const resolvedTarget = path.resolve(targetPath);
    const resolvedVault = path.resolve(vaultPath);
    // 1. Lexical boundary check
    if (
      resolvedTarget !== resolvedVault &&
      !resolvedTarget.startsWith(resolvedVault + path.sep)
    ) {
      return false;
    }
    // 2. Physical realpath boundary check (blocks symlinks pointing outside vault)
    const realVault = resolveCanonicalWithAncestors(resolvedVault);
    const realTarget = resolveCanonicalWithAncestors(resolvedTarget);
    return realTarget === realVault || realTarget.startsWith(realVault + path.sep);
  } catch {
    return false;
  }
}

/**
 * Check whether two paths refer to the exact same physical file on disk
 * (crucial on case-insensitive macOS APFS / Windows NTFS and Korean NFD/NFC filenames).
 */
function isSamePhysicalFile(pathA, pathB) {
  if (!pathA || !pathB) return false;
  try {
    if (!fs.existsSync(pathA) || !fs.existsSync(pathB)) return false;
    const stA = fs.statSync(pathA);
    const stB = fs.statSync(pathB);
    if (stA.ino && stB.ino && stA.ino > 0 && stA.dev === stB.dev && stA.ino === stB.ino) {
      return true;
    }
    return fs.realpathSync(pathA) === fs.realpathSync(pathB);
  } catch {
    return false;
  }
}

/**
 * Returns true only for safe non-executable document/media extensions and non-symlinks.
 */
function isSafeAssetToOpenDirectly(fullPath) {
  if (!fullPath || typeof fullPath !== 'string') return false;
  try {
    const lst = fs.lstatSync(fullPath);
    if (lst.isSymbolicLink() || !lst.isFile()) return false;
    const ext = path.extname(fullPath).toLowerCase();
    return SAFE_OPEN_ASSET_EXTS.has(ext);
  } catch {
    return false;
  }
}

function maskSecretValue(raw) {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return '';
  if (s.length <= 10) return MASK_SENTINEL;
  return `${s.slice(0, 4)}${MASK_SENTINEL}${s.slice(-4)}`;
}

function maskAISettingsForRenderer(aiObj) {
  const copy = { ...(aiObj || {}) };
  for (const keyName of SECRET_AI_KEYS) {
    copy[keyName] = maskSecretValue(copy[keyName]);
  }
  return copy;
}

/**
 * Merge incoming AI settings from renderer without losing real secrets when
 * the renderer echoes back a masked value containing `MASK_SENTINEL`.
 */
function mergeIncomingAISettings(existingAI, incomingAI, defaultAI = {}) {
  const base = { ...defaultAI, ...(existingAI || {}) };
  const incoming = { ...(incomingAI || {}) };
  delete incoming.detected;

  for (const [k, v] of Object.entries(incoming)) {
    if (SECRET_AI_KEYS.includes(k)) {
      const str = typeof v === 'string' ? v.trim() : '';
      if (str.includes(MASK_SENTINEL)) {
        // Unmodified masked placeholder -> preserve existing secret in main process
        continue;
      }
      base[k] = str;
    } else if (v !== undefined) {
      base[k] = v;
    }
  }
  return base;
}

function verifyConstantTimeToken(candidate, expected) {
  if (!expected || typeof expected !== 'string') return false;
  if (!candidate || typeof candidate !== 'string') return false;
  const bufA = Buffer.from(candidate, 'utf8');
  const bufB = Buffer.from(expected, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isValidLocalBridgeHost(hostHeader) {
  if (!hostHeader) return false;
  return /^(127\.0\.0\.1|localhost|\[::1\])(:\d{1,5})?$/i.test(String(hostHeader).trim());
}

function sanitizeCliModelId(modelStr) {
  const s = typeof modelStr === 'string' ? modelStr.trim() : '';
  if (!s) return '';
  if (s.startsWith('-')) return '';
  if (!/^[a-zA-Z0-9._:/@-]{1,80}$/.test(s)) return '';
  return s;
}

/**
 * Encrypt sensitive AI API keys using OS keychain (macOS Keychain / Windows DPAPI)
 * via Electron safeStorage before writing folio-config.json to disk.
 * Plaintext key fields are stripped from the persisted JSON object.
 */
function serializeConfigSecurely(configObj) {
  const clone = JSON.parse(JSON.stringify(configObj || {}));
  const ai = clone.ai || {};
  const canEncrypt =
    safeStorage &&
    typeof safeStorage.isEncryptionAvailable === 'function' &&
    safeStorage.isEncryptionAvailable();

  const encryptedSecrets = {};
  for (const keyName of SECRET_AI_KEYS) {
    const val = typeof ai[keyName] === 'string' ? ai[keyName].trim() : '';
    if (val && canEncrypt) {
      try {
        encryptedSecrets[keyName] = safeStorage.encryptString(val).toString('base64');
        delete ai[keyName];
      } catch (err) {
        console.error(`[security] Failed to encrypt ${keyName}:`, err);
      }
    } else if (!val) {
      delete ai[keyName];
    }
  }

  clone.ai = ai;
  if (Object.keys(encryptedSecrets).length > 0) {
    clone.aiSecretsEnc = encryptedSecrets;
  } else {
    delete clone.aiSecretsEnc;
  }

  // Bridge access tokens are session-only. Persist a feed-only token when OS encryption is available.
  delete clone.bridgeTokenEnc;
  if (clone.bridge) {
    delete clone.bridge.token;
    const calendarToken = clone.bridge.calendarToken;
    delete clone.bridge.calendarToken;
    if (calendarToken && canEncrypt) {
      try {
        clone.calendarTokenEnc = safeStorage.encryptString(calendarToken).toString('base64');
      } catch {
        // A feed token can remain active for this session without being persisted.
      }
    }
  }

  return clone;
}

/**
 * Decrypt API keys and the calendar feed token from folio-config.json on startup.
 * Returns { aiSecrets, calendarToken, migratedFromPlaintext }.
 */
function deserializeSecretsSecurely(parsed) {
  const aiSecrets = {};
  let migratedFromPlaintext = false;
  const canDecrypt =
    safeStorage &&
    typeof safeStorage.isEncryptionAvailable === 'function' &&
    safeStorage.isEncryptionAvailable();

  const encMap = parsed?.aiSecretsEnc || {};
  for (const keyName of SECRET_AI_KEYS) {
    if (encMap[keyName] && canDecrypt) {
      try {
        aiSecrets[keyName] = safeStorage.decryptString(Buffer.from(encMap[keyName], 'base64'));
        continue;
      } catch (err) {
        console.error(`[security] Failed to decrypt ${keyName}:`, err);
      }
    }
    // Auto-migrate legacy plaintext API key if present
    if (parsed?.ai?.[keyName]) {
      aiSecrets[keyName] = String(parsed.ai[keyName]);
      if (canDecrypt) migratedFromPlaintext = true;
    }
  }

  let calendarToken = '';
  if (parsed?.calendarTokenEnc && canDecrypt) {
    try {
      calendarToken = safeStorage.decryptString(Buffer.from(parsed.calendarTokenEnc, 'base64'));
    } catch {
      // An unreadable feed credential is replaced when the user copies a new subscription.
    }
  }
  return { aiSecrets, calendarToken, migratedFromPlaintext };
}

/**
 * Install strict Content-Security-Policy (CSP) in production Electron builds
 * to prevent XSS / unauthorized remote script execution / data exfiltration.
 */
function installProductionCSP(session) {
  if (!session?.webRequest) return;
  const csp = [
    "default-src 'self' folio-asset:",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob: folio-asset: https:",
    "media-src 'self' data: blob: folio-asset:",
    "frame-src 'self' folio-asset:",
    "object-src 'none'",
    "connect-src 'self' folio-asset://local http://127.0.0.1:*",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');

  session.webRequest.onHeadersReceived((details, callback) => {
    const url = details.url || '';
    // Apply strict app CSP to local HTML/file:// documents (folio-asset:// sets its own per-MIME headers)
    if (url.startsWith('file://')) {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [csp],
        },
      });
      return;
    }
    callback({ responseHeaders: details.responseHeaders });
  });
}

module.exports = {
  MASK_SENTINEL,
  SAFE_OPEN_ASSET_EXTS,
  isPathInsideVault,
  isSamePhysicalFile,
  isSafeAssetToOpenDirectly,
  maskSecretValue,
  maskAISettingsForRenderer,
  mergeIncomingAISettings,
  verifyConstantTimeToken,
  isValidLocalBridgeHost,
  sanitizeCliModelId,
  serializeConfigSecurely,
  deserializeSecretsSecurely,
  installProductionCSP,
};
