const { test } = require('node:test');
const assert = require('node:assert/strict');
const { transcriptionConfig, formatSpeakers } = require('../electron/transcription.cjs');

test('send language hints for both drafts and speaker analysis', () => {
  for (const speakers of [false, true]) {
    for (const language of ['ko-KR', 'en-US', 'auto']) {
      const config = transcriptionConfig(language, speakers);
      assert.deepEqual(config.language_codes, language === 'auto' ? [] : [language]);
      assert.equal(config.mode.diarization_mode, speakers ? 'speaker' : undefined);
      assert.deepEqual(config.mode.timestamp_granularities, speakers ? ['word'] : undefined);
    }
  }
});

test('keep Korean punctuation and group returning speakers using word metadata', () => {
  const text = '오늘 회의요? 네, 3시요. 네!';
  const annotations = ['오늘', '회의요', '네', '3시요', '네'].map((word, i) => ({
    type: 'word_info', text: word, speaker: 'spk:' + [0, 0, 1, 1, 0][i],
    start_index: Buffer.byteLength(text.slice(0, i === 4 ? text.lastIndexOf(word) : text.indexOf(word))),
  }));
  const result = formatSpeakers({ output_text: text, steps: [{
    type: 'model_output', content: [{ type: 'text', text, annotations }],
  }] });
  assert.deepEqual(result, {
    text: '화자 1 · 오늘 회의요?\n\n화자 2 · 네, 3시요.\n\n화자 1 · 네!', speakerCount: 2,
  });
});

test('support inline labels and keep unlabeled speech without inventing speakers', () => {
  assert.equal(formatSpeakers({ output_text: '[spk:0] 안녕 [spk:1] Hello' }).text,
    '화자 1 · 안녕\n\n화자 2 · Hello');
  assert.deepEqual(formatSpeakers({ output_text: '안녕하세요.' }), { text: '안녕하세요.', speakerCount: 0 });
});
