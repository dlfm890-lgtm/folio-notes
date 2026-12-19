const fs = require('fs');
const path = require('path');
const { randomUUID } = require('node:crypto');

/**
 * Create a timestamped backup copy of an external agent's config file
 * before Folio modifies it, so existing MCP servers can NEVER be lost.
 */
function writePrivateFile(filePath, content) {
  const destination = fs.existsSync(filePath) ? fs.realpathSync(filePath) : filePath;
  const temp = path.join(path.dirname(destination), `.folio-${randomUUID()}.tmp`);
  try {
    fs.writeFileSync(temp, content, { encoding: 'utf-8', mode: 0o600, flag: 'wx' });
    fs.renameSync(temp, destination);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

function buildMcpConfig(bridgeInfo, getNodeBinaryPath = () => 'node') {
  return {
    mcpServers: {
      folio: {
        command: bridgeInfo.nodePath || getNodeBinaryPath(),
        args: [bridgeInfo.mcpScriptPath],
        env: { FOLIO_BRIDGE_CREDENTIAL_FILE: bridgeInfo.credentialPath },
      },
    },
  };
}

function backupExternalConfig(configPath) {
  if (!fs.existsSync(configPath)) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = `${configPath}.folio-backup-${stamp}-${randomUUID()}.bak`;
  const savedConfig = fs.readFileSync(configPath);
  fs.writeFileSync(backupPath, savedConfig, { mode: 0o600, flag: 'wx' });
  return backupPath;
}

/**
 * Safely connect Folio MCP server to an external AI agent config.
 * - Always creates a backup before editing an existing config file.
 * - NEVER overwrites a non-empty JSON file with `{}` if JSON.parse fails!
 */
function connectAgentConfigSafe(def, bridgeInfo, getNodeBinaryPath) {
  fs.mkdirSync(path.dirname(def.configPath), { recursive: true });
  const server = buildMcpConfig(bridgeInfo, getNodeBinaryPath).mcpServers.folio;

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
      `command = ${JSON.stringify(server.command)}`,
      `args = [${JSON.stringify(bridgeInfo.mcpScriptPath)}]`,
      '',
      '[mcp_servers.folio.env]',
      `FOLIO_BRIDGE_CREDENTIAL_FILE = ${JSON.stringify(bridgeInfo.credentialPath)}`,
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
          `기존 ${def.name} 설정 파일(${path.basename(def.configPath)})을 JSON으로 해석할 수 없어 기존 MCP 설정 보호를 위해 덮어쓰기를 중단했습니다. 파일의 문법 오류나 주석을 확인해 주세요.`
        );
      }
      // Backup existing valid config before writing
      backupExternalConfig(def.configPath);
    }
  }

  let key = 'mcpServers';
  if (def.format === 'muse') {
    if ((parsed.schema_version !== undefined && parsed.schema_version !== 1) ||
        (Object.hasOwn(parsed, 'mcpServers') && Object.hasOwn(parsed, 'mcp_servers'))) {
      throw new Error('Muse Code 설정의 schema_version 또는 MCP 서버 항목을 확인해 주세요.');
    }
    parsed.schema_version = 1;
    // Honor the spelling already in use. Legacy settings also work in current Muse Code.
    if (!Object.hasOwn(parsed, 'mcpServers')) key = 'mcp_servers';
  }
  if (Object.hasOwn(parsed, key) && (!parsed[key] || typeof parsed[key] !== 'object' || Array.isArray(parsed[key]))) {
    throw new Error(`${def.name} MCP 서버 설정이 객체가 아니어서 수정하지 않았습니다.`);
  }
  parsed[key] ??= {};
  if (def.format === 'muse') {
    Object.assign(server, key === 'mcpServers'
      ? { type: 'stdio', required: false }
      : { transport: 'stdio', mode: 'optional' });
  }
  parsed[key].folio = server;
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
  const servers = parsed?.mcpServers || (def.format === 'muse' ? parsed?.mcp_servers : undefined);
  if (servers?.folio) {
    backupExternalConfig(def.configPath);
    delete servers.folio;
    writePrivateFile(def.configPath, `${JSON.stringify(parsed, null, 2)}\n`);
  }
}

module.exports = {
  backupExternalConfig,
  buildMcpConfig,
  writePrivateFile,
  connectAgentConfigSafe,
  disconnectAgentConfigSafe,
};
