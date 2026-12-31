const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { revision, files } = require('../vendor/supertonic/model-files.json');

const entries = Object.entries(files);
const downloadBytes = entries.reduce((sum, [, file]) => sum + file.size, 0);
const modelUrl = `https://huggingface.co/supertone-oss-archive/supertonic-3/resolve/${revision}/`;

function createSupertonicModels(userData) {
  const directory = path.join(userData, 'reader-models', `supertonic-3-${revision.slice(0, 8)}`);
  let download;
  let receivedBytes = 0;

  const getStatus = () => {
    const ready = entries.every(([name, file]) => {
      const stat = fs.lstatSync(path.join(directory, name), { throwIfNoEntry: false });
      return stat?.isFile() && stat.size === file.size;
    });
    return { ready, downloading: Boolean(download), receivedBytes: ready ? downloadBytes : receivedBytes, downloadBytes };
  };

  async function install(fetchFile) {
    await fsp.mkdir(path.dirname(directory), { recursive: true });
    const staging = await fsp.mkdtemp(path.join(path.dirname(directory), '.supertonic-'));
    try {
      for (const [name, file] of entries) {
        const target = path.join(staging, name);
        await fsp.mkdir(path.dirname(target), { recursive: true });
        const response = await fetchFile(modelUrl + name, { signal: AbortSignal.timeout(300_000) });
        if (!response.ok || !response.body) throw new Error(`Model download failed (HTTP ${response.status})`);
        let size = 0;
        const hash = createHash('sha256');
        const verify = new Transform({
          transform(chunk, _encoding, callback) {
            size += chunk.length;
            if (size > file.size) {
              callback(new Error('Unexpected model file size'));
              return;
            }
            hash.update(chunk);
            receivedBytes += chunk.length;
            callback(null, chunk);
          },
        });
        await pipeline(response.body, verify, fs.createWriteStream(target, { flags: 'wx', mode: 0o600 }));
        if (size !== file.size || hash.digest('hex') !== file.sha256) throw new Error('Model integrity check failed');
      }
      await fsp.copyFile(path.join(__dirname, '../vendor/supertonic/MODEL-LICENSE'), path.join(staging, 'LICENSE'));
      await fsp.rm(directory, { recursive: true, force: true });
      await fsp.rename(staging, directory);
    } finally {
      await fsp.rm(staging, { recursive: true, force: true });
    }
  }

  const ensureInstalled = (fetchFile = fetch) => {
    if (download) return download;
    if (getStatus().ready) return Promise.resolve();
    receivedBytes = 0;
    download = install(fetchFile).finally(() => {
      download = undefined;
      receivedBytes = 0;
    });
    return download;
  };

  return { directory, getStatus, ensureInstalled };
}

module.exports = { createSupertonicModels };
