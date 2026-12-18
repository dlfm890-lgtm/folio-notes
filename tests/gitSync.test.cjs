const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { syncVaultGitSafely } = require('../electron/modules/gitSync.cjs');

test('push valid changes when untracked attachments disappear during staging', { skip: process.platform === 'win32' }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'folio-git-race-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const realGit = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
  const vault = path.join(root, 'vault');
  const remote = path.join(root, 'remote.git');
  const shimDir = path.join(root, 'bin');
  fs.mkdirSync(vault);
  fs.mkdirSync(shimDir);
  fs.mkdirSync(path.join(vault, '_assets'));
  const git = (...args) => execFileSync(realGit, args, { cwd: vault, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git('init', '-q', '-b', 'main');
  git('init', '--bare', '-q', remote);
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'Folio test');

  const write = (name, text = 'test') => fs.writeFileSync(path.join(vault, name), text);
  const tracked = '_assets/이미 추적한 파일.pdf';
  const stagedDeletion = '_assets/이미 스테이징한 삭제.pdf';
  write(tracked);
  write(stagedDeletion);
  git('add', '--all');
  git('commit', '-qm', 'Baseline');
  git('rm', '--', stagedDeletion);
  fs.unlinkSync(path.join(vault, tracked));

  const afterStatus = '_assets/상태 수집 뒤 사라짐 (1).pdf';
  const beforeAdd = '_assets/추가 직전 사라짐 [1].pdf';
  const beforeRetry = '_assets/재시도 직전 사라짐 (2).pdf';
  const sound = '_assets/녹음 (최종) [1].wav';
  const note = '정상 노트.md';
  const nfc = '_assets/정상 문서 (NFC).pdf';
  const nfd = '_assets/정상 문서 (NFD).pdf'.normalize('NFD');
  for (const file of [afterStatus, beforeAdd, beforeRetry, sound, note, nfc, nfd]) write(file);
  const large = '_assets/용량 초과.wav';
  write(large);
  fs.truncateSync(path.join(vault, large), 45 * 1024 * 1024 + 1);
  const gitShimLog = path.join(root, 'shim.log');
  const shim = `#!${process.execPath}
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const args = process.argv.slice(2);
const remove = (file, when) => {
  if (!fs.existsSync(file)) return false;
  fs.unlinkSync(file);
  fs.appendFileSync(${JSON.stringify(gitShimLog)}, when + '\\n');
  return true;
};
if (args[1] === 'add') {
  const removed = args.includes(${JSON.stringify(beforeAdd)}) && remove(${JSON.stringify(beforeAdd)}, 'before-add');
  if (!removed && args.includes(${JSON.stringify(beforeRetry)})) remove(${JSON.stringify(beforeRetry)}, 'before-retry');
}
const result = spawnSync(${JSON.stringify(realGit)}, args, {
  input: args[0] === 'check-ignore' || args[1]?.startsWith('--batch-check=') ? fs.readFileSync(0) : undefined,
});
if (args[0] === 'status') remove(${JSON.stringify(afterStatus)}, 'after-status');
process.stdout.write(result.stdout || '');
process.stderr.write(result.stderr || '');
process.exit(result.status ?? 1);`;
  // Only check-ignore uses stdin. Do not wait for EOF on other commands
  // because an execFile pipe can stay open until the process exits.
  fs.writeFileSync(path.join(shimDir, 'git'), shim, { mode: 0o755 });

  const result = await syncVaultGitSafely({ cwd: vault, remoteUrl: remote, envPath: shimDir + path.delimiter + process.env.PATH });
  const remoteFiles = git('--git-dir=' + remote, 'ls-tree', '-rz', '--name-only', 'refs/heads/main').split('\0');
  assert.equal(result.status, 'partial');
  for (const file of [afterStatus, beforeAdd, beforeRetry]) {
    assert(result.skippedOtherFiles.includes(file + ' — 파일 확인 불가로 제외'));
    assert(!remoteFiles.includes(file));
  }
  assert(remoteFiles.includes(note));
  assert(remoteFiles.includes(sound));
  assert(remoteFiles.some(file => file.normalize('NFC') === nfc));
  assert(remoteFiles.some(file => file.normalize('NFC') === nfd.normalize('NFC')));
  assert(!remoteFiles.includes(tracked));
  assert(!remoteFiles.includes(stagedDeletion));
  assert(!remoteFiles.includes(large));
  assert(result.skippedLargeFiles.some(file => file.startsWith(path.basename(large))));
  assert(!result.skippedOtherFiles.some(line => line.includes(stagedDeletion)));
  assert.equal(fs.readFileSync(gitShimLog, 'utf8'), 'after-status\nbefore-add\nbefore-retry\n');

  git('--literal-pathspecs', 'add', '--', large);
  const remoteHead = git('--git-dir=' + remote, 'rev-parse', 'refs/heads/main');
  await assert.rejects(syncVaultGitSafely({ cwd: vault, remoteUrl: remote }), /45MB.*용량 초과/);
  assert.equal(git('--git-dir=' + remote, 'rev-parse', 'refs/heads/main'), remoteHead);
});
