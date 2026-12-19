const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { buildMcpConfig, connectAgentConfigSafe, disconnectAgentConfigSafe } = require('../electron/modules/agentConfig.cjs');

test('register Muse Code without copying a bearer token into settings', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'folio-muse-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const configPath = path.join(dir, 'settings.json');
  const def = { name: 'Muse Code', format: 'muse', configPath };
  const bridge = { nodePath: 'node', mcpScriptPath: '/local/mcp.cjs', credentialPath: '/local/.folio-bridge-access.json', token: 'sensitive-value' };
  const prior = { schema_version: 1, mcpServers: { other: { command: 'example' }, folio: { env: { FOLIO_BRIDGE_TOKEN: 'old-value' } } } };
  fs.writeFileSync(configPath, JSON.stringify(prior));
  connectAgentConfigSafe(def, bridge);
  const result = fs.readFileSync(configPath, 'utf8');
  assert.doesNotMatch(result, /sensitive-value|old-value|FOLIO_BRIDGE_TOKEN/);
  assert.deepEqual(JSON.parse(result), {
    ...prior,
    mcpServers: { other: prior.mcpServers.other, folio: { ...buildMcpConfig(bridge).mcpServers.folio, type: 'stdio', required: false } },
  });
  disconnectAgentConfigSafe(def);
  assert.deepEqual(JSON.parse(fs.readFileSync(configPath, 'utf8')).mcpServers, { other: prior.mcpServers.other });

  fs.unlinkSync(configPath);
  connectAgentConfigSafe(def, bridge);
  const fresh = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  assert.equal(fresh.schema_version, 1);
  assert.equal(fresh.mcp_servers.folio.transport, 'stdio');
  assert.equal(fresh.mcp_servers.folio.mode, 'optional');
});
