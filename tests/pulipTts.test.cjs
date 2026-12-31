const assert = require('node:assert/strict');
const { test } = require('node:test');
const { synthesizePulip, stopPulipTts } = require('../electron/modules/pulipTts.cjs');

test('PulipTTS can synthesize after a cancelled request', { timeout: 30_000 }, async t => {
  t.after(() => stopPulipTts());
  const input = { text: '안녕하세요. 폴리오 낭독입니다.', voice: 1, speed: 1, pitch: 0, range: 1 };
  const cancelled = synthesizePulip(input);
  stopPulipTts();
  assert.equal((await cancelled).length, 0);

  const pcm = await synthesizePulip(input);
  assert(pcm instanceof Float32Array);
  assert(pcm.length > 24_000);
  assert(pcm.some(sample => Math.abs(sample) > 0.01));
});
