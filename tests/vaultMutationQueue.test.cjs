const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runVaultMutation } = require('../electron/modules/vaultMutationQueue.cjs');

test('queue mutations for the same vault even when a previous mutation fails', async () => {
  let finishImport;
  const importGate = new Promise(resolve => { finishImport = resolve; });
  const actions = [];
  const importing = runVaultMutation('vault-a', async () => {
    actions.push('import');
    await importGate;
    throw new Error('import failed');
  });
  const synced = runVaultMutation('./vault-a', () => actions.push('sync'));
  await runVaultMutation('vault-b', () => actions.push('other vault sync'));
  const importRejected = assert.rejects(importing, /import failed/);
  finishImport();
  assert.deepEqual(actions, ['import', 'other vault sync']);
  await Promise.all([importRejected, synced]);
  assert.deepEqual(actions, ['import', 'other vault sync', 'sync']);
});
