const path = require('path');
const { safeStorage } = require('electron');

const SECRET_AI_KEYS = ['geminiApiKey', 'openaiApiKey', 'claudeApiKey'];

/**
 * Strict canonical path boundary check to prevent Path Traversal attacks
 * when any file path comes from renderer IPC payloads.
 */
function isPathInsideVault(targetPath, vaultPath) {
  if (!targetPath || !vaultPath || typeof targetPath !== 'string') return false;
  try {
    const resolvedTarget = path.resolve(targetPath);
    const resolvedVault = path.resolve(vaultPath);
    return (
      resolvedTarget === resolvedVault ||
      resolvedTarget.startsWith(resolvedVault + path.sep)
    );
  } catch {
    return false;
  }
}

/**
 * Encrypt sensitive AI API keys using OS keychain (macOS Keychain / Windows DPAPI)
 * via Electron safeStorage before writing folio-config.json to disk.
 * Plaintext key fields are stripped from the persisted JSON object.
 */
function serializeConfigSecurely(configObj) {
  const clone = JSON.parse(JSON.stringify(configObj || {}));
  const ai = clone.ai || {};
  const canEncrypt = safeStorage && typeof safeStorage.isEncryptionAvailable === 'function' && safeStorage.isEncryptionAvailable();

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

  // Also encrypt bridge bearer token if possible
  if (clone.bridge?.token && canEncrypt) {
    try {
      clone.bridgeTokenEnc = safeStorage.encryptString(String(clone.bridge.token)).toString('base64');
      delete clone.bridge.token;
    } catch {
      // keep fallback if encryption fails
    }
  }

  return clone;
}

/**
 * Decrypt API keys (and bridge token) from folio-config.json on startup.
 * Returns { aiSecrets, bridgeToken, migratedFromPlaintext }.
 */
function deserializeSecretsSecurely(parsed) {
  const aiSecrets = {};
  let migratedFromPlaintext = false;
  const canDecrypt = safeStorage && typeof safeStorage.isEncryptionAvailable === 'function' && safeStorage.isEncryptionAvailable();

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

  let bridgeToken = parsed?.bridge?.token || '';
  if (parsed?.bridgeTokenEnc && canDecrypt) {
    try {
      bridgeToken = safeStorage.decryptString(Buffer.from(parsed.bridgeTokenEnc, 'base64'));
    } catch {
      // ignore
    }
  } else if (bridgeToken && canDecrypt) {
    migratedFromPlaintext = true;
  }

  return { aiSecrets, bridgeToken, migratedFromPlaintext };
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
    "object-src 'self' folio-asset:",
    "connect-src 'self' http://127.0.0.1:*",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');

  session.webRequest.onHeadersReceived((details, callback) => {
    const url = details.url || '';
    // Apply strict CSP to app HTML/documents (not external OAuth/CDN if any)
    if (url.startsWith('file://') || url.startsWith('folio-asset://')) {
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
  isPathInsideVault,
  serializeConfigSecurely,
  deserializeSecretsSecurely,
  installProductionCSP,
};
