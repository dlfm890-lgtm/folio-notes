const fs = require('fs');
const path = require('path');

/**
 * Create a timestamped backup copy of an external agent's config file
 * before Folio modifies it, so existing MCP servers can NEVER be lost.
 */
function writePrivateFile(filePath, content) {
  fs.writeFileSync(filePath, content, { encoding: 'utf-8', mode: 0o600 });
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // Windows chmod best-effort
  }
}

function backupExternalConfig(configPath) {
  if (!fs.existsSync(configPath)) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = `${configPath}.folio-backup-${stamp}.bak`;
  fs.copyFileSync(configPath, backupPath);
  try {
    fs.chmodSync(backupPath, 0o600);
  } catch {
    // Windows chmod best-effort
  }
  return backupPath;
}

/**
 * Safely connect Folio MCP server to an external AI agent config.
 * - Always creates a backup before editing an existing config file.
 * - NEVER overwrites a non-empty JSON file with `{}` if JSON.parse fails!
 */
function connectAgentConfigSafe(def, bridgeInfo, getNodeBinaryPath) {
  fs.mkdirSync(path.dirname(def.configPath), { recursive: true });
  const nodeBin = bridgeInfo.nodePath || getNodeBinaryPath();

  if (def.format === 'toml') {
    let toml = '';
    if (fs.existsSync(def.configPath)) {
      backupExternalConfig(def.configPath);
      toml = fs.readFileSync(def.configPath, 'utf-8');
    }
    toml = toml.replace(/\r?\n?\[mcp_servers\.folio\][\s\S]*?(?=\r?\n\[|$)/g, '');
    toml = toml.replace(/\r?\n?\[mcp_servers\.folio\.env\][\s\S]*?(?=\r?\n\[|$)/g, '');
    const block = [
      '',
      '[mcp_servers.folio]',
      `command = ${JSON.stringify(nodeBin)}`,
      `args = [${JSON.stringify(bridgeInfo.mcpScriptPath)}]`,
      '',
      '[mcp_servers.folio.env]',
      `FOLIO_BRIDGE_URL = ${JSON.stringify(bridgeInfo.baseUrl)}`,
      `FOLIO_BRIDGE_TOKEN = ${JSON.stringify(bridgeInfo.token)}`,
      '',
    ].join('\n');
    const nextToml = toml.trimEnd() ? `${toml.trimEnd()}\n${block}` : block.trimStart();
    writePrivateFile(def.configPath, nextToml);
    return;
  }

  let parsed = {};
  if (fs.existsSync(def.configPath)) {
    const raw = fs.readFileSync(def.configPath, 'utf-8');
    if (raw.trim().length > 0) {
      try {
        const obj = JSON.parse(raw);
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
          throw new Error('Root JSON value is not an object');
        }
        parsed = obj;
      } catch (err) {
        throw new Error(
          `기존 ${def.name} 설정 파일(${path.basename(def.configPath)})을 JSON으로 해석할 수 없어 기존 MCP 설정 보호를 위해 덮어쓰기를 중단했습니다. 파일의 문법 오류나 주석을 확인해 주세요. (${err.message})`
        );
      }
      // Backup existing valid config before writing
      backupExternalConfig(def.configPath);
    }
  }

  parsed.mcpServers = parsed.mcpServers && typeof parsed.mcpServers === 'object' ? parsed.mcpServers : {};
  parsed.mcpServers.folio = {
    command: nodeBin,
    args: [bridgeInfo.mcpScriptPath],
    env: {
      FOLIO_BRIDGE_URL: bridgeInfo.baseUrl,
      FOLIO_BRIDGE_TOKEN: bridgeInfo.token,
    },
  };
  writePrivateFile(def.configPath, `${JSON.stringify(parsed, null, 2)}\n`);
}

function disconnectAgentConfigSafe(def) {
  if (!fs.existsSync(def.configPath)) return;
  if (def.format === 'toml') {
    backupExternalConfig(def.configPath);
    let toml = fs.readFileSync(def.configPath, 'utf-8');
    toml = toml.replace(/\r?\n?\[mcp_servers\.folio\][\s\S]*?(?=\r?\n\[|$)/g, '');
    toml = toml.replace(/\r?\n?\[mcp_servers\.folio\.env\][\s\S]*?(?=\r?\n\[|$)/g, '');
    writePrivateFile(def.configPath, `${toml.trimEnd()}\n`);
    return;
  }
  const raw = fs.readFileSync(def.configPath, 'utf-8');
  if (!raw.trim()) return;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `기존 ${def.name} 설정 파일(${path.basename(def.configPath)})의 JSON 형식이 올바르지 않아 안전을 위해 수정하지 않았습니다.`
    );
  }
  if (parsed?.mcpServers?.folio) {
    backupExternalConfig(def.configPath);
    delete parsed.mcpServers.folio;
    writePrivateFile(def.configPath, `${JSON.stringify(parsed, null, 2)}\n`);
  }
}

module.exports = {
  backupExternalConfig,
  connectAgentConfigSafe,
  disconnectAgentConfigSafe,
};
