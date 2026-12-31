const path = require('node:path');
const { Worker } = require('node:worker_threads');

let worker;
let workerModel;
let pending;

function finishPending(error, pcm) {
  if (!pending) return;
  const { resolve, reject, timer } = pending;
  pending = undefined;
  clearTimeout(timer);
  if (error) reject(error);
  else resolve(pcm);
}

function stopPulipTts(error) {
  finishPending(error, new Float32Array(0));
  const previous = worker;
  worker = undefined;
  workerModel = undefined;
  if (previous) void previous.terminate();
}

function getWorker(modelDirectory) {
  if (worker && workerModel === modelDirectory) return worker;
  if (worker) stopPulipTts();
  const created = new Worker(path.join(__dirname, 'pulipWorker.cjs'));
  worker = created;
  workerModel = modelDirectory;
  created.on('message', ({ pcm, error }) => {
    if (worker !== created) return;
    if (error) {
      console.error('Reader TTS inference failed:', error);
      stopPulipTts(new Error('낭독 음성 생성에 실패했습니다.'));
    } else {
      finishPending(null, pcm);
    }
  });
  created.on('error', error => {
    if (worker !== created) return;
    console.error('Reader TTS worker failed:', error.message);
    stopPulipTts(new Error('낭독 엔진을 시작하지 못했습니다.'));
  });
  created.on('exit', () => {
    if (worker === created) stopPulipTts(new Error('낭독 엔진 실행이 종료됐습니다.'));
  });
  return created;
}

function synthesizePulip({ text, voice, speed, pitch, range } = {}, modelDirectory) {
  if (typeof text !== 'string' || !text.trim() || text.length > 240 ||
      (!Number.isInteger(voice) || voice < 0 || voice > (modelDirectory ? 9 : 2)) || !Number.isFinite(speed) || speed < 0.75 || speed > 1.5 ||
      !Number.isFinite(pitch) || pitch < -6 || pitch > 6 ||
      !Number.isFinite(range) || range < 0.5 || range > 1.5) {
    throw new Error('낭독 문장이나 음성 설정을 확인해 주세요.');
  }
  if (pending) throw new Error('낭독 엔진이 앞 문장을 처리하고 있습니다.');
  const activeWorker = getWorker(modelDirectory);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => stopPulipTts(new Error('낭독 음성 생성 시간이 초과됐습니다.')), 60_000);
    pending = { resolve, reject, timer };
    try {
      activeWorker.postMessage({ text, voice, speed, pitch, range, modelDirectory });
    } catch (error) {
      stopPulipTts(error);
    }
  });
}

module.exports = { synthesizePulip, stopPulipTts };
