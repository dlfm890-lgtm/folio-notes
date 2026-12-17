function transcriptionConfig(language, speakers) {
  const mode = { type: 'verbatim' };
  if (speakers) {
    mode.diarization_mode = 'speaker';
    mode.timestamp_granularities = ['word'];
  }
  return {
    mode,
    language_codes: language === 'ko-KR' || language === 'en-US' ? [language] : [],
  };
}

// Keep the original punctuation and whitespace, including Korean spacing.
// Word offsets in the API refer to UTF-8 bytes, not JS string positions.
function formatSpeakers(response) {
  const blocks = (response.steps || []).filter(s => s.type === 'model_output')
    .flatMap(s => s.content || []).filter(b => b.type === 'text');
  const raw = (response.output_text || blocks.map(b => b.text).join('\n')).trim();
  const names = new Map();
  const label = id => {
    const key = String(id).replace(/^spk[:_]/i, '');
    if (!names.has(key)) names.set(key, names.size + 1);
    return '화자 ' + names.get(key) + ' · ';
  };
  const inline = /\s*\[?\bspk[:_](\d+)\]?:?\s*/gi;
  if (raw.match(inline)) {
    return { text: raw.replace(inline, (_, id) => '\n\n' + label(id)).trim(), speakerCount: names.size };
  }
  const turns = [];
  for (const block of blocks) {
    const words = (block.annotations || []).filter(a => a.type === 'word_info' && a.text);
    const text = block.text || words.map(w => w.text).join(' ');
    const bytes = Buffer.from(text);
    let cursor = 0;
    let start = 0;
    let speaker;
    for (const word of words) {
      const token = word.text.trim();
      if (!token) continue;
      let pos = text.indexOf(token, cursor);
      if (Number.isInteger(word.start_index) && word.start_index >= 0 && word.start_index < bytes.length) {
        const offset = bytes.subarray(0, word.start_index).toString().length;
        if (offset >= cursor && text.startsWith(token, offset)) pos = offset;
      }
      if (pos < 0) continue;
      cursor = pos + token.length;
      if (word.speaker == null || word.speaker === '') continue;
      if (speaker !== undefined && speaker !== word.speaker) {
        turns.push(label(speaker) + text.slice(start, pos).trim());
        start = pos;
      }
      speaker = word.speaker;
    }
    const tail = text.slice(start).trim();
    if (tail) turns.push((speaker === undefined ? '' : label(speaker)) + tail);
  }
  return { text: names.size ? turns.join('\n\n') : raw, speakerCount: names.size };
}

module.exports = { transcriptionConfig, formatSpeakers };
