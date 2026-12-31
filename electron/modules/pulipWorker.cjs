const { parentPort } = require('node:worker_threads');
const fs = require('node:fs/promises');
const path = require('node:path');
const ort = require('onnxruntime-web/wasm');
const { phonemize } = require('../vendor/pulip-tts/korean-g2p.cjs');

ort.env.wasm.numThreads = 1;
const modelPath = path.join(__dirname, '../vendor/pulip-tts/pulip-tts-v1.0.0-int8.onnx');
let session;
let supertonic;
const supertonicVoices = new Map();

const intTensor = (values, shape) => new ort.Tensor('int64', BigInt64Array.from(values, BigInt), shape);
const scalar = value => new ort.Tensor('float32', Float32Array.of(value), [1]);

async function synthesizeSupertonic({ text, voice, speed, modelDirectory }) {
  const { loadTextToSpeech, loadVoiceStyle } = require('../vendor/supertonic/helper.cjs');
  supertonic ??= await loadTextToSpeech(path.join(modelDirectory, 'onnx'));
  const voiceId = voice < 5 ? `F${voice + 1}` : `M${voice - 4}`;
  if (!supertonicVoices.has(voice)) {
    supertonicVoices.set(voice, loadVoiceStyle([path.join(modelDirectory, 'voice_styles', voiceId + '.json')]));
  }
  const { wav, duration } = await supertonic.batch([text], ['ko'], supertonicVoices.get(voice), 8, speed);
  return Float32Array.from(wav.slice(0, Math.round(duration[0] * supertonic.sampleRate)));
}

parentPort.on('message', async (input) => {
  try {
    if (input.modelDirectory) {
      const pcm = await synthesizeSupertonic(input);
      parentPort.postMessage({ pcm }, [pcm.buffer]);
      return;
    }
    const { text, voice, speed, pitch, range } = input;
    const { ids, stress } = phonemize(text);
    if (ids.length <= 2) {
      parentPort.postMessage({ pcm: new Float32Array(0) });
      return;
    }
    session ??= await ort.InferenceSession.create(await fs.readFile(modelPath), {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });
    const { audio } = await session.run({
      tokens: intTensor(ids, [1, ids.length]),
      stress: intTensor(stress, [1, stress.length]),
      voice: intTensor([voice], [1]),
      speed: scalar(speed),
      pitch_shift: scalar(pitch * Math.log(2) / 12),
      pitch_range: scalar(range),
    });
    // Copy output away from the runtime before transferring it across threads.
    const pcm = Float32Array.from(audio.data);
    parentPort.postMessage({ pcm }, [pcm.buffer]);
  } catch (error) {
    parentPort.postMessage({ error: error?.message || 'Reader synthesis failed' });
  }
});
