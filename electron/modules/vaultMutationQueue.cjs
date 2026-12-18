const path = require('node:path');

const pendingByVault = new Map();

async function runVaultMutation(vaultPath, mutate) {
  const key = path.resolve(vaultPath);
  const previous = pendingByVault.get(key);
  const current = previous ? previous.then(mutate, mutate) : Promise.resolve().then(mutate);
  pendingByVault.set(key, current);

  try {
    return await current;
  } finally {
    if (pendingByVault.get(key) === current) pendingByVault.delete(key);
  }
}

module.exports = { runVaultMutation };
