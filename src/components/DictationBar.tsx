import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, X, Loader2, Sparkles, Settings } from 'lucide-react';
import { AISettings, DictationLanguage } from '../types';
import { storage } from '../utils/storage';

export interface DictationCompletePayload {
  transcript: string;
  audioPath?: string;
  audioTitle?: string;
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
  onOpenSettings,
}) => {
  const [status, setStatus] = useState<'idle' | 'recording' | 'finalizing' | 'refining' | 'summarizing' | 'error'>('idle');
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
  const fullPcmRef = useRef<Int16Array[]>([]);
  const chunkHasSpeechRef = useRef(false);
  const lastSpeechAtRef = useRef(0);
  const chunkStartAtRef = useRef(0);
  const inFlightRef = useRef(false);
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
      fullPcmRef.current = [];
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

    startRecording();
    return () => {
      cancelledRef.current = true;
      stopResources();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const flushAudioChunk = async (force = false) => {
    if (cancelledRef.current) return;
    if (inFlightRef.current && !force) return;
    if (pcmQueueRef.current.length === 0) return;

    const hadSpeech = chunkHasSpeechRef.current;
    const chunks = pcmQueueRef.current;
    pcmQueueRef.current = [];
    chunkHasSpeechRef.current = false;
    chunkStartAtRef.current = 0;

    if (!hadSpeech && !force) return;

    const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
    // Require at least ~0.35s of audio
    if (totalLen < 5600) return;

    const merged = new Int16Array(totalLen);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }

    inFlightRef.current = true;
    setIsChunkBusy(true);
    try {
      const base64Audio = encodeWavBase64(merged);
      const res = await storage.transcribeAudio({
        base64Audio,
        mimeType: 'audio/wav',
        language: languageRef.current,
        engine: settings.dictationEngine,
        cleanup: cleanupRef.current,
        previousText: transcriptRef.current,
        mode: 'live',
        contextTitle: pageTitle,
      });

      if (!cancelledRef.current && res.text) {
        const piece = res.text.trim();
        if (piece) {
          const nextFull = transcriptRef.current
            ? `${transcriptRef.current} ${piece}`
            : piece;
          transcriptRef.current = nextFull;
          setLiveTranscript(nextFull);
          onStreamText(nextFull);
        }
      }
    } catch (err: any) {
      if (!cancelledRef.current) {
        setErrorMsg(err?.message || '받아쓰기 연결 중 오류가 발생했습니다.');
        setStatus('error');
        stopResources();
      }
    } finally {
      inFlightRef.current = false;
      setIsChunkBusy(false);
    }
  };

  const startRecording = async () => {
    cancelledRef.current = false;
    setErrorMsg(null);
    setLiveTranscript('');
    transcriptRef.current = '';
    pcmQueueRef.current = [];
    fullPcmRef.current = [];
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
            `실시간 음성인식 오류 (${ev.error}). 설정(⚙️)에서 'Gemini 3.5 Transcribe' 엔진 사용을 권장합니다.`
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
      streamRef.current = stream;

      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);

      const processor = ctx.createScriptProcessor(4096, 1, 1);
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
        if (rms > 0.012) {
          if (!chunkHasSpeechRef.current) {
            chunkStartAtRef.current = now;
          }
          chunkHasSpeechRef.current = true;
          lastSpeechAtRef.current = now;
        }
        const down = downsampleTo16k(input, ctx.sampleRate);
        fullPcmRef.current.push(down);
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
      const tick = () => {
        analyser.getByteFrequencyData(freqData);
        const bars: number[] = [];
        for (let i = 0; i < 16; i++) {
          const val = freqData[i] || 0;
          bars.push(Math.max(4, Math.min(26, Math.round((val / 255) * 26))));
        }
        setLevels(bars);
        animFrameRef.current = requestAnimationFrame(tick);
      };
      tick();

      setStatus('recording');
      timerRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
      // VAD-aware chunking: flush 0.75s after speech pauses, or at 4.5s max continuous speech
      flushIntervalRef.current = setInterval(() => {
        if (!chunkHasSpeechRef.current || inFlightRef.current) return;
        const now = Date.now();
        const silenceMs = now - lastSpeechAtRef.current;
        const speechDurMs = now - chunkStartAtRef.current;
        if (silenceMs >= 750 || speechDurMs >= 4500) {
          flushAudioChunk(false);
        }
      }, 150);
    } catch (err: any) {
      setStatus('error');
      setErrorMsg(
        err?.name === 'NotAllowedError'
          ? '마이크 권한이 거부되었습니다. macOS 시스템 설정 > 개인정보 보호 및 보안 > 마이크에서 Folio 권한을 허용해 주세요.'
          : err?.message || '마이크에 접근할 수 없습니다.'
      );
    }
  };

  const handleFinish = async () => {
    if (flushIntervalRef.current) {
      clearInterval(flushIntervalRef.current);
      flushIntervalRef.current = null;
    }

    setStatus('finalizing');

    if (settings.dictationEngine !== 'browser' || storage.isElectron()) {
      // Wait briefly if an earlier chunk is still returning
      let waitCount = 0;
      while (inFlightRef.current && waitCount < 35) {
        await new Promise((r) => setTimeout(r, 120));
        waitCount++;
      }
      await flushAudioChunk(true);
    }

    stopResources();

    // Build full uninterrupted WAV once (used for both audio attachment & 2-Pass final refinement)
    let fullWavBase64: string | null = null;
    if (fullPcmRef.current.length > 0) {
      const totalLen = fullPcmRef.current.reduce((acc, c) => acc + c.length, 0);
      if (totalLen > 4000) {
        const merged = new Int16Array(totalLen);
        let off = 0;
        for (const c of fullPcmRef.current) {
          merged.set(c, off);
          off += c.length;
        }
        fullWavBase64 = encodeWavBase64(merged);
      }
    }

    // 1. Save full audio recording to _assets/ if enabled
    let audioPath: string | undefined;
    let audioTitle: string | undefined;
    if (attachAudio && fullWavBase64) {
      try {
        const timeLabel = new Date().toTimeString().slice(0, 5);
        audioTitle = `음성 녹음 ${timeLabel}`;
        const saved = await storage.saveAudioBase64(fullWavBase64, 'wav', timeLabel.replace(':', ''));
        audioPath = saved.relativePath;
      } catch (err) {
        console.error('Failed to save audio file:', err);
      }
    }

    // 2. 2-Pass Final Refinement: transcribe the entire uninterrupted audio once for maximum accuracy
    let finalTranscript = transcriptRef.current.trim();
    if (
      fullWavBase64 &&
      fullWavBase64.length < 18 * 1024 * 1024 && // safety cap (~7 min WAV)
      (settings.dictationEngine !== 'browser' || storage.isElectron())
    ) {
      setStatus('refining');
      try {
        const refined = await storage.transcribeAudio({
          base64Audio: fullWavBase64,
          mimeType: 'audio/wav',
          language: languageRef.current,
          engine: settings.dictationEngine,
          cleanup: cleanupRef.current,
          mode: 'final',
          contextTitle: pageTitle,
        });
        if (refined.text && refined.text.trim()) {
          finalTranscript = refined.text.trim();
          transcriptRef.current = finalTranscript;
          setLiveTranscript(finalTranscript);
          onStreamText(finalTranscript);
        }
      } catch (err) {
        console.error('2-Pass final refinement failed, keeping live draft:', err);
      }
    }

    // 3. Auto-summarize transcript via AI if enabled
    let summary: string | undefined;
    if (autoSummarize && finalTranscript.length >= 15) {
      setStatus('summarizing');
      try {
        const hasGemini = Boolean(
          settings.geminiApiKey?.trim() || settings.detected?.hasEnvGeminiKey
        );
        const provider = hasGemini ? 'gemini' : 'codex';
        const res = await storage.runAI({
          provider,
          prompt:
            '아래 음성 받아쓰기 내용을 핵심 요약(2~4줄 불릿)과 할 일(있다면)만 간결한 한국어 마크다운으로 정리해 줘. 인사말이나 부연 설명은 생략해 줘.',
          context: finalTranscript,
        });
        summary = res.text?.trim();
      } catch (err) {
        console.error('Auto-summarize failed:', err);
      }
    }

    onStreamComplete({
      transcript: finalTranscript,
      audioPath,
      audioTitle,
      summary,
    });
    onClose();
  };

  const handleCancel = () => {
    cancelledRef.current = true;
    stopResources();
    onStreamCancel();
    onClose();
  };

  if (!open) return null;

  const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const secs = String(elapsed % 60).padStart(2, '0');

  const engineLabel =
    settings.dictationEngine === 'gemini'
      ? 'Gemini 실시간 받아쓰기'
      : settings.dictationEngine === 'openai'
      ? 'OpenAI Whisper'
      : '브라우저 음성인식';

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-full max-w-[620px] px-4">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl p-3.5 space-y-2.5">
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
                    : status === 'error'
                    ? '받아쓰기 오류'
                    : '준비 중'}
                </span>
                <span className="font-mono text-[12px] text-[var(--text-muted)]">
                  {mins}:{secs}
                </span>
                <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                  {engineLabel}
                </span>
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
            {status === 'recording' && (
              <button
                type="button"
                onClick={handleFinish}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-[12.5px] font-medium shadow-sm"
              >
                <Square size={12} className="fill-white" />
                완료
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
              onClick={handleCancel}
              className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
              title="취소"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Live streaming transcript preview */}
        {status !== 'error' && (
          <div className="px-3 py-2 rounded-lg bg-[var(--bg-sidebar)] text-[13px] text-[var(--text-primary)] max-h-24 overflow-y-auto min-h-[36px]">
            {liveTranscript ? (
              <span>{liveTranscript}</span>
            ) : (
              <span className="text-[var(--text-muted)]">
                말씀하시면 약 2초 간격으로 페이지에 실시간으로 텍스트가 입력됩니다...
              </span>
            )}
          </div>
        )}

        {/* Error message */}
        {errorMsg && (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/25 text-[12.5px] text-rose-600 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Options bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)] text-[12px] text-[var(--text-muted)]">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as DictationLanguage)}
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

            {settings.dictationEngine === 'gemini' && (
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
        </div>
      </div>
    </div>
  );
};
