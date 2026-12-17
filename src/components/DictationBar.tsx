import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, X, Loader2, Sparkles, Settings } from 'lucide-react';
import { AISettings, DictationLanguage } from '../types';
import { RecordingBuffer, PART_SECONDS } from '../utils/recordingBuffer';
import { storage } from '../utils/storage';

function clockLabel(seconds: number) {
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
}

async function timed<T>(work: Promise<T>, ms: number, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) throw new Error('인식 대기 취소');
  let interrupt: () => void = () => {};
  let timer: number | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => {
      interrupt = () => reject(new Error('인식 대기 취소'));
      signal?.addEventListener('abort', interrupt, { once: true });
      timer = window.setTimeout(() => reject(new Error('인식 시간 초과')), ms);
    })]);
  } finally {
    signal?.removeEventListener('abort', interrupt);
    window.clearTimeout(timer);
  }
}

export interface DictationCompletePayload {
  transcript: string;
  attachments: string[];
  summary?: string;
}

interface DictationBarProps {
  open: boolean;
  settings: AISettings;
  pageTitle?: string;
  onClose: () => void;
  onStreamStart: () => void;
  onStreamText: (fullText: string) => void;
  onStreamComplete: (payload: DictationCompletePayload) => void;
  flushSaves: () => Promise<void>;
  onStreamCancel: () => void;
  onOpenSettings: () => void;
}

function downsampleTo16k(input: Float32Array, inputRate: number): Int16Array {
  if (inputRate === 16000) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = inputRate / 16000;
  const newLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Int16Array(newLen);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < newLen) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i++) {
      accum += input[i];
      count++;
    }
    const sample = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    out[offsetResult] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return out;
}

function encodeWavBase64(samples16k: Int16Array): string {
  const byteLength = samples16k.length * 2;
  const buffer = new ArrayBuffer(44 + byteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + byteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, byteLength, true);

  const bytes = new Uint8Array(buffer);
  const pcmBytes = new Uint8Array(samples16k.buffer, samples16k.byteOffset, byteLength);
  bytes.set(pcmBytes, 44);

  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export const DictationBar: React.FC<DictationBarProps> = ({
  open,
  settings,
  pageTitle,
  onClose,
  onStreamStart,
  onStreamText,
  onStreamComplete,
  onStreamCancel,
  flushSaves,
  onOpenSettings,
}) => {
  const [status, setStatus] = useState<'idle' | 'paused' | 'recording' | 'finalizing' | 'refining' | 'summarizing' | 'error'>('idle');
  const [isChunkBusy, setIsChunkBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>(Array(16).fill(4));
  const [language, setLanguage] = useState<DictationLanguage>(settings.dictationLanguage || 'ko-KR');
  const [cleanup, setCleanup] = useState<boolean>(settings.dictationCleanup ?? true);
  const [attachAudio, setAttachAudio] = useState<boolean>(true);
  const [autoSummarize, setAutoSummarize] = useState<boolean>(true);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const flushIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const speechRecRef = useRef<any>(null);

  const pcmQueueRef = useRef<Int16Array[]>([]);
  const bufferRef = useRef<RecordingBuffer | null>(null);
  const files = useRef<string[]>([]);
  const drafts = useRef<string[]>([]);
  const finishing = useRef(false);
  const speakerRef = useRef(false);
  const [previewSpeakers, setPreviewSpeakers] = useState(false);
  const [speakerText, setSpeakerText] = useState('');
  const speakerWindow = useRef({ enabled: false, chunks: [] as Int16Array[], length: 0, speech: false });
  const resetSpeakerWindow = (enabled: boolean) => {
    speakerWindow.current = { enabled, chunks: [], length: 0, speech: false };
    setPreviewSpeakers(enabled);
    setSpeakerText('');
  };
  const audioOnly = useRef(false);
  const [skipRecognition, setSkipRecognition] = useState(false);
  const chunkPart = useRef(0);
  const [speakers, setSpeakers] = useState(false);
  const [progress, setProgress] = useState('');
  const runId = useRef(0);
  const chunkHasSpeechRef = useRef(false);
  const lastSpeechAtRef = useRef(0);
  const chunkStartAtRef = useRef(0);
  const liveQueue = useRef({ pending: 0, issued: 0, next: 0, results: new Map<number, { part: number; text: string }>() });
  const interruptAI = useRef(new AbortController());
  const closingWindow = useRef(false);
  const closeNow = useRef<() => void>(() => {});
  const preview = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (preview.current) preview.current.scrollTop = preview.current.scrollHeight;
  }, [liveTranscript]);
  const transcriptRef = useRef('');
  const cancelledRef = useRef(false);
  const languageRef = useRef(language);
  const cleanupRef = useRef(cleanup);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    cleanupRef.current = cleanup;
  }, [cleanup]);

  useEffect(() => {
    setLanguage(settings.dictationLanguage || 'ko-KR');
    setCleanup(settings.dictationCleanup ?? true);
  }, [settings.dictationLanguage, settings.dictationCleanup]);

  const stopResources = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (flushIntervalRef.current) {
      clearInterval(flushIntervalRef.current);
      flushIntervalRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) {
      cancelledRef.current = true;
      stopResources();
      setStatus('idle');
      setIsChunkBusy(false);
      setElapsed(0);
      setLiveTranscript('');
      transcriptRef.current = '';
      pcmQueueRef.current = [];
      setProgress('');
      speakerRef.current = false;
      setSpeakers(false);
      resetSpeakerWindow(false);
      setErrorMsg(null);
      return;
    }

    // In Electron, browser Web Speech API is not supported; use Gemini engine
    const effectiveEngine =
      storage.isElectron() && settings.dictationEngine === 'browser'
        ? 'gemini'
        : settings.dictationEngine;

    if (
      effectiveEngine === 'gemini' &&
      !settings.geminiApiKey?.trim() &&
      !settings.detected?.hasEnvGeminiKey
    ) {
      setStatus('error');
      setErrorMsg(
        'Gemini 받아쓰기를 사용하려면 Gemini API 키가 필요합니다. 아래 "설정" 버튼을 눌러 API 키를 입력해 주세요.'
      );
      return;
    }

    if (
      settings.dictationEngine === 'openai' &&
      !settings.openaiApiKey?.trim() &&
      !settings.detected?.hasEnvOpenAIKey
    ) {
      setStatus('error');
      setErrorMsg(
        'OpenAI 받아쓰기를 사용하려면 OpenAI API 키가 필요합니다. 아래 "설정" 버튼을 눌러 API 키를 입력해 주세요.'
      );
      return;
    }

    const preventClose = (event: BeforeUnloadEvent) => {
      if (bufferRef.current) {
        event.preventDefault();
        event.returnValue = false;
        closingWindow.current = true;
        closeNow.current();
      }
    };
    window.addEventListener('beforeunload', preventClose);
    startRecording();
    return () => {
      runId.current++;
      interruptAI.current.abort();
      window.removeEventListener('beforeunload', preventClose);
      void bufferRef.current?.dispose().catch(console.error);
      bufferRef.current = null;
      cancelledRef.current = true;
      stopResources();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const flushAudioChunk = async () => {
    if (cancelledRef.current) return;
    const queue = liveQueue.current;
    if (queue.pending >= 2 || finishing.current) return;
    if (pcmQueueRef.current.length === 0) return;

    const hadSpeech = chunkHasSpeechRef.current;
    const chunks = pcmQueueRef.current;
    pcmQueueRef.current = [];
    chunkHasSpeechRef.current = false;
    chunkStartAtRef.current = 0;

    if (!hadSpeech) return;

    const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
    // Require at least ~0.35s of audio
    if (totalLen < 5600) return;

    const merged = new Int16Array(totalLen);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }

    const run = runId.current;
    const part = chunkPart.current;
    const sequence = queue.issued++;
    queue.pending++;
    let piece = "";
    setIsChunkBusy(true);
    try {
      const base64Audio = encodeWavBase64(merged);
      const res = await timed(storage.transcribeAudio({
        base64Audio,
        mimeType: 'audio/wav',
        language: languageRef.current,
        engine: settings.dictationEngine,
        cleanup: cleanupRef.current,
        previousText: transcriptRef.current.slice(-160),
        speakers: false,
        mode: 'live',
        contextTitle: pageTitle,
      }), 7000, interruptAI.current.signal);
      piece = res.text.trim();
      if (piece && run === runId.current && !finishing.current) setErrorMsg(null);
    } catch (err) {
      if (run === runId.current && !cancelledRef.current && !finishing.current) {
        const msg = err instanceof Error ? err.message : '';
        const reason = /429|quota/i.test(msg) ? 'API 사용량 제한' :
          /401|403|API_KEY_INVALID/i.test(msg) ? 'API 키 또는 권한 확인 필요' : '실시간 인식 지연';
        setErrorMsg(reason + ' · 녹음은 계속됩니다. 완료 시 다시 인식합니다.');
      }
    } finally {
      queue.pending--;
      if (run === runId.current && !cancelledRef.current && !finishing.current) {
        queue.results.set(sequence, { part, text: piece });
        while (queue.results.has(queue.next)) {
          const item = queue.results.get(queue.next)!;
          queue.results.delete(queue.next++);
          if (!item.text) continue;
          drafts.current[item.part] = ((drafts.current[item.part] || '') + ' ' + item.text).trim();
          const sep = ' ';
          transcriptRef.current = [transcriptRef.current, item.text].filter(Boolean).join(sep);
          setLiveTranscript(transcriptRef.current);
          onStreamText(transcriptRef.current);
        }
        setIsChunkBusy(queue.pending > 0);
      }
    }
  };

  // A short recognition request cannot maintain voice identities across calls.
  // Keep the optional longer speaker preview separate from the note's live draft.
  const collectSpeakerPreview = (data: Int16Array, speech: boolean) => {
    const batch = speakerWindow.current;
    if (!batch.enabled || finishing.current) return;
    batch.chunks.push(data);
    batch.length += data.length;
    batch.speech ||= speech;
    if (batch.length < 15 * 16000) return;
    const { chunks, length, speech: hasSpeech } = batch;
    batch.chunks = [];
    batch.length = 0;
    batch.speech = false;
    if (!hasSpeech) {
      setSpeakerText('');
      return;
    }
    const samples = new Int16Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      samples.set(chunk, offset);
      offset += chunk.length;
    }
    const valid = () => batch === speakerWindow.current && !cancelledRef.current && !finishing.current;
    void timed(storage.transcribeAudio({
      base64Audio: encodeWavBase64(samples), mimeType: 'audio/wav',
      language: languageRef.current, engine: 'gemini', mode: 'live', speakers: true,
    }), 12000, interruptAI.current.signal).then(result => {
      if (!valid()) return;
      setSpeakerText(result.speakerCount ? result.text : '이 구간에서 화자를 구분하지 못했습니다.');
    }).catch(() => {
      if (valid()) setSpeakerText('미리보기를 불러오지 못했습니다. 완료 시 다시 분석합니다.');
    });
  };

  const startRecording = async () => {
    cancelledRef.current = false;
    setErrorMsg(null);
    setLiveTranscript('');
    transcriptRef.current = '';
    pcmQueueRef.current = [];
    const run = ++runId.current;
    audioOnly.current = false;
    setSkipRecognition(false);
    drafts.current = [];
    files.current = [];
    liveQueue.current = { pending: 0, issued: 0, next: 0, results: new Map() };
    interruptAI.current = new AbortController();
    closingWindow.current = false;
    finishing.current = false;
    chunkHasSpeechRef.current = false;
    setElapsed(0);
    onStreamStart();

    // Browser Web Speech API mode (web preview only; Electron uses Gemini/OpenAI streaming)
    if (settings.dictationEngine === 'browser' && !storage.isElectron()) {
      const SpeechRec =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SpeechRec) {
        setStatus('error');
        setErrorMsg(
          '이 환경에서는 브라우저 음성인식을 지원하지 않습니다. 설정에서 Gemini 엔진을 선택해 주세요.'
        );
        return;
      }
      try {
        const rec = new SpeechRec();
        rec.lang = language === 'auto' ? 'ko-KR' : language;
        rec.continuous = true;
        rec.interimResults = true;

        let finalStr = '';
        rec.onresult = (event: any) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            if (res.isFinal) finalStr += res[0].transcript + ' ';
            else interim += res[0].transcript;
          }
          const combined = (finalStr + interim).trim();
          transcriptRef.current = combined;
          setLiveTranscript(combined);
          if (combined) onStreamText(combined);
        };
        rec.onerror = (ev: any) => {
          setStatus('error');
          setErrorMsg(
            `실시간 음성인식 오류 (${ev.error}). 설정(⚙️)에서 'Gemini' 엔진 사용을 권장합니다.`
          );
          stopResources();
        };
        rec.start();
        speechRecRef.current = rec;
        setStatus('recording');
        timerRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
      } catch (err: any) {
        setStatus('error');
        setErrorMsg(err?.message || '마이크를 시작할 수 없습니다.');
      }
      return;
    }

    // Real-time streaming WAV mode (Gemini / OpenAI) with noise suppression & auto gain
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      if (run !== runId.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      streamRef.current = stream;
      const buffer = await RecordingBuffer.open(() => {
        if (run !== runId.current || finishing.current) return;
        stopResources();
        setErrorMsg('임시 저장 공간이 부족해 녹음을 멈췄습니다. 지금까지의 내용을 저장해 주세요.');
        setStatus('paused');
      });
      if (run !== runId.current) {
        await buffer.dispose();
        return;
      }
      bufferRef.current = buffer;
      stream.getAudioTracks()[0].onended = () => {
        if (run !== runId.current || finishing.current) return;
        stopResources();
        setErrorMsg('마이크 연결이 끊겼습니다. 지금까지의 녹음을 저장해 주세요.');
        setStatus('paused');
      };

      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') await ctx.resume();
      if (run !== runId.current || finishing.current) return;
      const source = ctx.createMediaStreamSource(stream);

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);

      const processor = ctx.createScriptProcessor(2048, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (cancelledRef.current) return;
        const input = e.inputBuffer.getChannelData(0);
        let sumSq = 0;
        for (let i = 0; i < input.length; i++) {
          sumSq += input[i] * input[i];
        }
        const rms = Math.sqrt(sumSq / input.length);
        const now = Date.now();
        if (rms > 0.006) {
          if (!chunkHasSpeechRef.current) {
            chunkStartAtRef.current = now;
            chunkPart.current = buffer.part;
          }
          chunkHasSpeechRef.current = true;
          lastSpeechAtRef.current = now;
        }
        const down = downsampleTo16k(input, ctx.sampleRate);
        buffer.append(down);
        collectSpeakerPreview(down, rms > 0.006);
        // A slow network must never turn the live preview into an unbounded queue.
        if (pcmQueueRef.current.length * down.length > 16000 * 30) {
          pcmQueueRef.current = [];
          chunkPart.current = buffer.part;
          setErrorMsg('실시간 미리보기가 지연됐습니다. 전체 녹음은 완료 시 처리합니다.');
        }
        // Only buffer audio once speech has started (or keep small 0.5s pre-roll)
        if (chunkHasSpeechRef.current || pcmQueueRef.current.length < 3) {
          pcmQueueRef.current.push(down);
        } else {
          pcmQueueRef.current.shift();
          pcmQueueRef.current.push(down);
        }
      };

      // Mute output so microphone never echoes through speakers
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);

      // Live waveform animation
      const freqData = new Uint8Array(analyser.frequencyBinCount);
      let lastFrame = -Infinity;
      const tick = (now = performance.now()) => {
        animFrameRef.current = requestAnimationFrame(tick);
        if (now - lastFrame < 80) return;
        lastFrame = now;
        analyser.getByteFrequencyData(freqData);
        const bars: number[] = [];
        for (let i = 0; i < 16; i++) {
          const val = freqData[i] || 0;
          bars.push(Math.max(4, Math.min(26, Math.round((val / 255) * 26))));
        }
        setLevels(bars);
      };
      tick();

      setStatus('recording');
      timerRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
      // Prefer brief pauses and bound latency during continuous speech.
      flushIntervalRef.current = setInterval(() => {
        if (!chunkHasSpeechRef.current || liveQueue.current.pending >= 2) return;
        const now = Date.now();
        const silenceMs = now - lastSpeechAtRef.current;
        const speechDurMs = now - chunkStartAtRef.current;
        if (silenceMs >= 350 || speechDurMs >= 1600) {
          void flushAudioChunk();
        }
      }, 100);
    } catch (err: any) {
      if (run !== runId.current) return;
      stopResources();
      void bufferRef.current?.dispose().catch(console.error);
      bufferRef.current = null;
      setStatus('error');
      setErrorMsg(
        err?.name === 'NotAllowedError'
          ? '마이크 권한이 거부되었습니다. macOS 시스템 설정 > 개인정보 보호 및 보안 > 마이크에서 Folio 권한을 허용해 주세요.'
          : err?.message || '마이크에 접근할 수 없습니다.'
      );
    }
  };

  const handleFinish = async () => {
    if (finishing.current) return;
    finishing.current = true;
    stopResources();
    setStatus('finalizing');
    const buffer = bufferRef.current;
    try {
      // The full recording already includes the pending live chunk.
      setIsChunkBusy(false);
      setErrorMsg(null);
      if (cancelledRef.current) return;
      const parts = buffer?.parts || 0;
      const sections: string[] = [];
      const attachments: string[] = [];
      const warnings: string[] = [];
      const time = new Date().toTimeString().slice(0, 5);
      for (let index = 0; buffer && index < parts; index++) {
        setProgress(`${index + 1}/${parts}`);
        const pcm = await buffer.read(index);
        const audio = encodeWavBase64(pcm);
        const offset = clockLabel(index * PART_SECONDS);
        if (attachAudio) {
          setStatus('finalizing');
          if (!files.current[index]) {
            const saved = await storage.saveAudioBase64(audio, 'wav', time + '-' + (index + 1));
            files.current[index] = saved.relativePath;
          }
          attachments.push(`![음성 녹음 ${time}${parts > 1 ? ' · ' + offset : ''}](${files.current[index]})`);
        }
        if (cancelledRef.current) return;
        setStatus('refining');
        const request = (speakers: boolean) => timed(storage.transcribeAudio({
          base64Audio: audio, mimeType: 'audio/wav', language: languageRef.current,
          engine: settings.dictationEngine, cleanup: cleanupRef.current,
          mode: 'final', contextTitle: pageTitle, speakers,
        }), 120000, interruptAI.current.signal);
        let text = '';
        if (!audioOnly.current && speakerRef.current && pcm.length >= 5600) {
          try {
            const result = await request(true);
            text = result.text.trim();
            if (!text) throw new Error();
            if (result.speakerCount === 0) warnings.push(offset + ' 화자 정보 없음 · 원문 유지');
            if (result.speakerCount === 1) warnings.push(offset + ' 한 명의 목소리만 감지됨');
          } catch {
            if (!audioOnly.current) warnings.push(offset + ' 화자 구분 실패');
          }
        }
        if (!audioOnly.current && !text && pcm.length >= 5600) {
          try { text = (await request(false)).text.trim(); }
          catch { /* Keep the corresponding live draft below. */ }
        }
        const draft = drafts.current[index] || '';
        if (!text && draft) {
          text = draft;
          warnings.push(offset + ' 실시간 초안 사용');
        }
        if (!text && pcm.length >= 5600) {
          if (!attachAudio && !audioOnly.current) throw new Error(offset + ' 구간의 인식 결과가 없습니다. 녹음 첨부를 켜거나 다시 시도해 주세요.');
          text = audioOnly.current ? (attachAudio ? '[녹음만 저장]' : '') : '[무음 또는 인식 결과 없음 · 녹음 확인 필요]';
        }
        if (text) sections.push(parts > 1 ? `**${offset}**\n\n${text}` : text);
      }
      if (cancelledRef.current) return;
      let finalTranscript = sections.join('\n\n') || transcriptRef.current.trim();
      if (speakerRef.current && parts > 1) warnings.unshift('화자 번호는 각 녹음 구간에서 따로 부여됩니다.');
      if (warnings.length) finalTranscript += '\n\n> ' + warnings.join(' · ');
      setLiveTranscript(finalTranscript);
      let summary: string | undefined;
      if (!audioOnly.current && autoSummarize && finalTranscript.length >= 15) {
        setStatus('summarizing');
        try {
          const provider = settings.geminiApiKey?.trim() || settings.detected?.hasEnvGeminiKey ? 'gemini' : 'codex';
          const result = await timed(storage.runAI({
            provider, prompt: '다음 받아쓰기의 주요 논점과 할 일을 한국어로 요약하세요. 구간별 화자 번호가 같아도 같은 사람으로 가정하지 마세요.',
            context: finalTranscript,
          }), 90000, interruptAI.current.signal);
          summary = result.text?.trim();
        } catch { if (!audioOnly.current) finalTranscript += '\n\n> AI 요약 실패 · 받아쓰기 원문을 유지했습니다.'; }
      }
      if (cancelledRef.current) return;
      onStreamComplete({ transcript: finalTranscript, attachments, summary });
      await flushSaves();
      bufferRef.current = null;
      if (buffer) void buffer.dispose().catch(console.error);
      onClose();
      if (closingWindow.current) window.setTimeout(() => window.close(), 0);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : '녹음 처리에 실패했습니다.');
      closingWindow.current = false;
      setStatus('paused');
    } finally {
      finishing.current = false;
    }
  };

  const handleCancel = () => {
    if (finishing.current) return;
    if (bufferRef.current && !window.confirm('지금까지의 녹음과 받아쓰기를 취소할까요?')) return;
    cancelledRef.current = true;
    stopResources();
    onStreamCancel();
    onClose();
  };

  closeNow.current = () => {
    if (!bufferRef.current) {
      handleCancel();
      return;
    }
    if (!attachAudio && !window.confirm('음성 첨부가 꺼져 있어 인식되지 않은 구간은 저장되지 않습니다. 현재 초안만 저장하고 닫을까요?')) {
      closingWindow.current = false;
      return;
    }
    audioOnly.current = true;
    setSkipRecognition(true);
    interruptAI.current.abort();
    if (!finishing.current) void handleFinish();
  };

  if (!open) return null;

  const engineLabel =
    (settings.dictationEngine === 'gemini' || (settings.dictationEngine === 'browser' && storage.isElectron()))
      ? 'Gemini 실시간 받아쓰기'
      : settings.dictationEngine === 'openai'
      ? 'OpenAI Whisper'
      : '브라우저 음성인식';

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-full max-w-[620px] px-4">
      <div className="max-h-[85vh] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          {/* Left: Status Indicator & Waveform */}
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                status === 'recording'
                  ? 'bg-rose-500 text-white animate-pulse'
                  : status === 'finalizing' || status === 'refining' || status === 'summarizing'
                  ? 'bg-blue-500 text-white'
                  : 'bg-[var(--bg-active)] text-[var(--text-muted)]'
              }`}
            >
              {status === 'finalizing' || status === 'refining' || status === 'summarizing' ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <Mic size={17} />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[13.5px] font-semibold">
                  {status === 'recording'
                    ? '실시간 받아쓰기 중...'
                    : status === 'finalizing'
                    ? '음성 파일 저장 중...'
                    : status === 'refining'
                    ? '전체 오디오 정밀 재인식 중...'
                    : status === 'summarizing'
                    ? 'AI 핵심 요약 생성 중...'
                    : status === 'paused' ? '녹음 보관 중'
                    : status === 'error'
                    ? '받아쓰기 오류'
                    : '준비 중'}
                </span>
                <span className="font-mono text-[12px] text-[var(--text-muted)]">
                  {clockLabel(elapsed)} {progress}
                </span>
                <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                  {engineLabel}
                </span>
                <span className="dictation-beta">베타</span>
                {isChunkBusy && status === 'recording' && (
                  <span className="text-[11px] text-blue-500 flex items-center gap-1">
                    <Loader2 size={11} className="animate-spin" />
                    변환 중
                  </span>
                )}
              </div>

              {status === 'recording' && settings.dictationEngine !== 'browser' && (
                <div className="flex items-end gap-[3px] h-5 mt-1">
                  {levels.map((h, i) => (
                    <span
                      key={i}
                      style={{ height: `${h}px` }}
                      className="w-[3px] rounded-full bg-rose-500/80 transition-all duration-75"
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            {(status === 'recording' || status === 'paused') && (
              <button
                type="button"
                onClick={handleFinish}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-[12.5px] font-medium shadow-sm"
              >
                <Square size={12} className="fill-white" />
                {status === 'paused' ? '저장 재시도' : '완료'}
              </button>
            )}
            {status === 'error' && (
              <>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[12px]"
                >
                  <Settings size={13} />
                  설정
                </button>
                <button
                  type="button"
                  onClick={startRecording}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-medium"
                >
                  다시 시도
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => closeNow.current()}
              className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
              title="AI 대기 없이 저장하고 닫기"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Live streaming transcript preview */}
        {status !== 'error' && (
          <div ref={preview} className="px-3 py-2 rounded-lg bg-[var(--bg-sidebar)] text-[13px] text-[var(--text-primary)] max-h-24 overflow-y-auto min-h-[36px]">
            {liveTranscript ? (
              <span className="whitespace-pre-wrap">{liveTranscript.slice(-600)}</span>
            ) : (
              <span className="text-[var(--text-muted)]">
                말씀하시면 약 2초 간격으로 페이지에 실시간으로 텍스트가 입력됩니다...
              </span>
            )}
          </div>
        )}

        {(status === 'recording' || status === 'paused') && (
          <button type="button" className="text-xs text-[var(--text-muted)] hover:underline" onClick={handleCancel}>
            녹음 취소
          </button>
        )}
        {finishing.current && (
          <button type="button" className="text-xs text-blue-500 hover:underline"
            disabled={skipRecognition} onClick={() => closeNow.current()}>
            {skipRecognition ? '저장 중…' : 'AI 대기 없이 저장하고 닫기'}
          </button>
        )}

        {/* Error message */}
        {errorMsg && (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/25 text-[12.5px] text-rose-600 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Options bar */}
        {speakers && (
          <div className="space-y-1 text-xs text-[var(--text-muted)]">
            <p>완료 시 5분씩 화자를 구분합니다. 번호는 구간마다 달라질 수 있습니다.</p>
            {status === 'recording' && (
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={previewSpeakers}
                  onChange={e => resetSpeakerWindow(e.target.checked)} />
                15초마다 화자 미리보기 (Gemini 추가 사용량 발생)
              </label>
            )}
            {previewSpeakers && status === 'recording' && (
              <div className="max-h-24 overflow-y-auto rounded-md bg-[var(--bg-sidebar)] p-2 whitespace-pre-wrap">
                {speakerText || '대화가 모이면 이곳에 구간별 임시 화자 번호가 표시됩니다.'}
              </div>
            )}
          </div>
        )}
        {attachAudio && <p className="text-xs text-[var(--text-muted)]">녹음은 5분씩 나눠 첨부합니다. 시간당 약 115MB를 사용합니다.</p>}
        <fieldset disabled={finishing.current} className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)] text-[12px] text-[var(--text-muted)]">
          <div className="flex flex-wrap items-center gap-3">
            {settings.dictationEngine !== 'openai' && storage.isElectron() && (
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={speakers} onChange={e => {
                  speakerRef.current = e.target.checked;
                  setSpeakers(e.target.checked);
                  resetSpeakerWindow(false);
                }} />
                화자 구분 (실험)
              </label>
            )}
            <select
              value={language}
              onChange={(e) => {
                languageRef.current = e.target.value as DictationLanguage;
                setLanguage(languageRef.current);
                resetSpeakerWindow(previewSpeakers);
              }}
              className="bg-transparent outline-none cursor-pointer hover:text-[var(--text-primary)]"
            >
              <option value="ko-KR" className="bg-[var(--bg-elevated)]">
                한국어
              </option>
              <option value="en-US" className="bg-[var(--bg-elevated)]">
                English
              </option>
              <option value="auto" className="bg-[var(--bg-elevated)]">
                자동 감지
              </option>
            </select>

            <label className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={attachAudio}
                onChange={(e) => setAttachAudio(e.target.checked)}
                className="rounded accent-rose-500"
              />
              <span>🎙 음성 첨부</span>
            </label>

            <label className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={autoSummarize}
                onChange={(e) => setAutoSummarize(e.target.checked)}
                className="rounded accent-blue-500"
              />
              <Sparkles size={11} />
              <span>완료 시 AI 요약</span>
            </label>

            {settings.dictationEngine === 'gemini' && !speakers && (
              <label className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={cleanup}
                  onChange={(e) => setCleanup(e.target.checked)}
                  className="rounded accent-blue-500"
                />
                <span>문장 정리</span>
              </label>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="hover:text-[var(--text-primary)] underline underline-offset-2"
          >
            엔진 변경
          </button>
        </fieldset>
      </div>
    </div>
  );
};
