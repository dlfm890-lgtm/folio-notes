import { useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Pause, Play, SkipBack, SkipForward, Square } from 'lucide-react';
import type { PageDoc, ReaderSpeechSettings, SupertonicStatus } from '../types';

const MAX_SEGMENT_LENGTH = 110;
const sampleRates = { pulip: 24_000, supertonic: 44_100 };
const supertonicLicense = 'https://huggingface.co/supertone-oss-archive/supertonic-3/blob/aafc6e32416a594460b32413efc49d7fe4ce6d46/LICENSE';
const voices = {
  pulip: ['풀잎', '서리', '바람'],
  supertonic: ['F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5'],
};
const buttonClass = 'flex items-center gap-1.5 rounded-lg border border-current/20 px-2.5 py-1.5 text-xs hover:bg-current/10 disabled:opacity-50';

function speechSegments(markdown: string) {
  const text = markdown
    .replace(/^[ \t]*(```|~~~)[^\n]*\n[\s\S]*?^[ \t]*\1[^\n]*(?:\n|$)/gm, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_whole, target, label) => label || target)
    .replace(/^\s*(?:>\s*)+\[!\w+\]\s*/gm, '')
    .replace(/^[ \t]*(?:#{1,6}\s+|[>]+\s*|[-+*]\s+(?:\[[ xX]\]\s+)?)/gm, '')
    .replace(/^[ \t]*(?:[-*_]{3,}|[|\s:,-]+)$/gm, '')
    .replace(/<\/?[a-zA-Z][^>]*>/g, '')
    .replace(/[`*~|]/g, '')
    .replace(/https?:\/\/[^\s]+/g, '');
  const splitter = new Intl.Segmenter('ko', { granularity: 'sentence' });
  const segments: string[] = [];
  for (const line of text.split('\n')) {
    for (const { segment } of splitter.segment(line.trim())) {
      let words = Array.from(segment.trim());
      while (words.length > MAX_SEGMENT_LENGTH) {
        const boundary = words.slice(0, MAX_SEGMENT_LENGTH + 1).lastIndexOf(' ');
        const count = boundary > 0 ? boundary : MAX_SEGMENT_LENGTH;
        segments.push(words.slice(0, count).join(''));
        words = Array.from(words.slice(count).join('').trimStart());
      }
      if (words.length) segments.push(words.join(''));
    }
  }
  return segments;
}

function playSegment(context: AudioContext, pcm: Float32Array, sampleRate: number, signal: AbortSignal) {
  if (signal.aborted || !pcm.length) return Promise.resolve();
  const buffer = context.createBuffer(1, pcm.length, sampleRate);
  buffer.getChannelData(0).set(pcm);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);

  return new Promise<void>((resolve) => {
    const finish = () => {
      signal.removeEventListener('abort', stop);
      source.onended = null;
      source.disconnect();
      resolve();
    };
    const stop = () => {
      source.stop();
      finish();
    };
    source.onended = finish;
    signal.addEventListener('abort', stop, { once: true });
    source.start();
  });
}

type Playback = { context: AudioContext; controller: AbortController };
type Status = 'idle' | 'loading' | 'playing' | 'paused';

export function ReaderSpeechControls({ page, dark, articleRef }: {
  page: PageDoc;
  dark: boolean;
  articleRef: RefObject<HTMLElement | null>;
}) {
  const [settings, setSettings] = useState<ReaderSpeechSettings>({ voice: 0, speed: 1, pitch: 0, range: 1 });
  const [engine, setEngine] = useState<keyof typeof sampleRates>('pulip');
  const [model, setModel] = useState<SupertonicStatus | null>(null);
  const [installing, setInstalling] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [message, setMessage] = useState('');
  const [position, setPosition] = useState(0);
  const [selection, setSelection] = useState('');
  const [readingSelection, setReadingSelection] = useState(false);
  const segments = useMemo(() => speechSegments(`${page.title}\n${page.content}`), [page.title, page.content]);
  const playback = useRef<Playback | null>(null);
  const supported = Boolean(window.folio?.synthesizeReaderSpeech);

  const stop = () => {
    const active = playback.current;
    if (!active) return;
    playback.current = null;
    active.controller.abort();
    void active.context.close().catch(() => {});
    void window.folio?.stopReaderSpeech?.().catch(() => {});
  };

  useEffect(() => stop, []);

  useEffect(() => {
    const updateSelection = () => {
      const current = window.getSelection();
      const article = articleRef.current;
      setSelection(current && article && current.anchorNode && current.focusNode &&
        article.contains(current.anchorNode) && article.contains(current.focusNode) ? current.toString().trim() : '');
    };
    document.addEventListener('selectionchange', updateSelection);
    return () => document.removeEventListener('selectionchange', updateSelection);
  }, [articleRef]);

  useEffect(() => {
    if (engine !== 'supertonic') return;
    let active = true;
    const refresh = () => {
      void window.folio?.getSupertonicStatus?.().then(current => {
        if (active) setModel(current);
      }).catch(() => {});
    };
    refresh();
    const timer = installing || model?.downloading ? window.setInterval(refresh, 750) : undefined;
    return () => {
      active = false;
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [engine, installing, model?.downloading]);

  const installModel = async () => {
    if (!accepted || installing || !window.folio?.installSupertonic) return;
    setInstalling(true);
    setMessage('');
    try {
      setModel(await window.folio.installSupertonic(true));
      setMessage('Supertonic 3를 설치했습니다.');
    } catch {
      setMessage('모델 설치에 실패했습니다. 인터넷 연결이나 저장 공간을 확인하고 다시 시도해 주세요.');
    } finally {
      setInstalling(false);
    }
  };

  const start = async (startAt = position, selectedText = '') => {
    const synthesizeSpeech = window.folio?.synthesizeReaderSpeech;
    if (!synthesizeSpeech || playback.current || (engine === 'supertonic' && !model?.ready)) return;
    const isSelection = Boolean(selectedText);
    const queue = isSelection ? speechSegments(selectedText) : segments;
    if (!queue.length) {
      setMessage('읽을 본문이 없습니다.');
      return;
    }

    let context: AudioContext;
    try {
      context = new AudioContext();
    } catch {
      setMessage('오디오 출력을 시작하지 못했습니다.');
      return;
    }
    const active = { context, controller: new AbortController() };
    playback.current = active;
    setReadingSelection(isSelection);
    setStatus('loading');
    setMessage('음성을 준비하는 중…');

    const synthesize = (text: string) => synthesizeSpeech({ ...settings, text, engine })
      .then(pcm => ({ pcm }), (error: unknown) => ({ error }));

    try {
      await active.context.resume();
      if (active.controller.signal.aborted) return;
      const first = isSelection ? 0 : Math.min(startAt, queue.length - 1);
      let next = synthesize(queue[first]);
      for (let index = first; index < queue.length; index += 1) {
        const result = await next;
        if (active.controller.signal.aborted) return;
        if ('error' in result) throw result.error;
        if (index + 1 < queue.length) next = synthesize(queue[index + 1]);
        if (!isSelection) setPosition(index);
        setStatus(current => current === 'paused' ? 'paused' : 'playing');
        setMessage(`${isSelection ? '선택 영역 · ' : ''}${index + 1} / ${queue.length} 구간`);
        await playSegment(active.context, result.pcm, sampleRates[engine], active.controller.signal);
        if (active.controller.signal.aborted) return;
      }
      if (!isSelection) setPosition(0);
      setMessage('낭독을 마쳤습니다.');
    } catch {
      if (!active.controller.signal.aborted) {
        void window.folio?.stopReaderSpeech?.().catch(() => {});
        setMessage('음성을 재생하지 못했습니다. 다시 시도해 주세요.');
      }
    } finally {
      if (playback.current === active) {
        playback.current = null;
        await active.context.close().catch(() => {});
        if (!playback.current) {
          setStatus('idle');
          setReadingSelection(false);
        }
      }
    }
  };

  const togglePause = async () => {
    const active = playback.current;
    if (!active) return;
    const paused = status === 'paused';
    try {
      if (paused) await active.context.resume();
      else await active.context.suspend();
      if (playback.current === active) setStatus(paused ? 'playing' : 'paused');
    } catch {
      if (playback.current === active) setMessage('재생 상태를 변경하지 못했습니다.');
    }
  };

  const movePosition = (offset: number) => {
    const target = Math.max(0, Math.min(segments.length - 1, position + offset));
    const resume = status === 'playing' || status === 'loading';
    stop();
    setPosition(target);
    setStatus('idle');
    setMessage('');
    if (resume) void start(target);
  };

  const isActive = status !== 'idle';
  const needsModel = engine === 'supertonic' && !model?.ready;
  const downloadActive = installing || model?.downloading;
  const downloadProgress = model ? Math.floor(100 * model.receivedBytes / model.downloadBytes) : 0;
  const selectClass = `rounded border border-current/20 px-1.5 py-1 ${dark ? 'bg-neutral-900 text-neutral-100' : 'bg-white text-neutral-900'}`;
  return (
    <section aria-label={engine === 'pulip' ? 'PulipTTS 음성 낭독' : 'Supertonic 3 음성 낭독'} className="shrink-0 border-b border-current/10 px-6 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {supported && (
          <label className="flex items-center gap-1.5">
            낭독 엔진
            <select className={selectClass} disabled={isActive || installing} value={engine}
              onChange={e => {
                setEngine(e.target.value as keyof typeof sampleRates);
                setSettings(value => ({ ...value, voice: 0 }));
                setMessage('');
              }}>
              <option value="pulip">PulipTTS</option>
              {window.folio?.getSupertonicStatus && <option value="supertonic">Supertonic 3</option>}
            </select>
          </label>
        )}
        {supported && engine === 'supertonic' && model?.ready && (
          <button type="button" className="underline underline-offset-2 opacity-75"
            onClick={() => void window.folio?.openExternal(supertonicLicense)}>모델 이용 조건</button>
        )}
        {supported && !needsModel && (
          <>
            <label className="flex items-center gap-1.5">
              목소리
              <select className={selectClass} disabled={isActive} value={settings.voice}
                onChange={e => setSettings(value => ({ ...value, voice: Number(e.target.value) }))}>
                {voices[engine].map((voice, index) => <option value={index} key={voice}>{voice}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-1.5">
              속도
              <select className={selectClass} disabled={isActive} value={settings.speed}
                onChange={e => setSettings(value => ({ ...value, speed: Number(e.target.value) }))}>
                {[0.75, 0.9, 1, 1.1, 1.25, 1.5].map(value => <option key={value} value={value}>{value}×</option>)}
              </select>
            </label>
            <div className="flex items-center gap-2">
              <button type="button" className={buttonClass} aria-label="이전 낭독 구간" title="이전 구간"
                disabled={readingSelection || position <= 0} onClick={() => movePosition(-1)}><SkipBack size={13} /></button>
              {isActive ? (
                <>
                  <button type="button" className={buttonClass} onClick={() => void togglePause()}>
                    {status === 'paused' ? <Play size={13} /> : <Pause size={13} />}
                    {status === 'paused' ? '계속' : '일시 정지'}
                  </button>
                  <button type="button" className={buttonClass} onClick={() => {
                    stop();
                    setStatus('idle');
                    setReadingSelection(false);
                    setMessage('');
                  }}><Square size={12} /> 중지</button>
                </>
              ) : (
                <button type="button" className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}
                  onClick={() => void start()}><Play size={13} /> 재생</button>
              )}
              <button type="button" className={buttonClass} aria-label="다음 낭독 구간" title="다음 구간"
                disabled={readingSelection || position >= segments.length - 1} onClick={() => movePosition(1)}><SkipForward size={13} /></button>
            </div>
            {selection && !isActive && (
              <button type="button" className={buttonClass} onMouseDown={e => e.preventDefault()}
                onClick={() => void start(0, selection)}>선택한 글 읽기</button>
            )}
            <span role="status" className="opacity-70">{message || (segments.length > 0 ? `${position + 1} / ${segments.length} 구간` : '')}</span>
          </>
        )}
        {!supported && <span className="opacity-70">Folio 데스크톱 앱에서 음성을 재생할 수 있습니다.</span>}
      </div>
      {supported && needsModel && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-current/10 pt-2">
          <span>모델 다운로드 약 400MB</span>
          <button type="button" className="underline underline-offset-2"
            onClick={() => void window.folio?.openExternal(supertonicLicense)}>OpenRAIL 이용 조건 보기</button>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={accepted} disabled={downloadActive}
              onChange={e => setAccepted(e.target.checked)} />
            모델 이용 조건에 동의
          </label>
          <button type="button" className={buttonClass} disabled={!accepted || downloadActive}
            onClick={() => void installModel()}>모델 설치</button>
          <span role="status">{downloadActive ? `다운로드 중 ${downloadProgress}%` : message}</span>
        </div>
      )}
      {supported && !needsModel && !readingSelection && segments[position] && (
        <p className="mt-1 truncate opacity-65" title={segments[position]}>{segments[position]}</p>
      )}
      {supported && engine === 'pulip' && (
        <details className="mt-2">
          <summary className="w-fit cursor-pointer opacity-75">음높이와 억양</summary>
          <div className="flex flex-wrap items-center gap-4 py-2">
            <label className="flex items-center gap-2">음높이
              <input type="range" min={-6} max={6} step={1} disabled={isActive} value={settings.pitch}
                onChange={e => setSettings(value => ({ ...value, pitch: Number(e.target.value) }))} />
              <span className="w-5 text-right tabular-nums">{settings.pitch}</span>
            </label>
            <label className="flex items-center gap-2">억양 폭
              <input type="range" min={0.5} max={1.5} step={0.1} disabled={isActive} value={settings.range}
                onChange={e => setSettings(value => ({ ...value, range: Number(e.target.value) }))} />
              <span className="w-6 text-right tabular-nums">{settings.range.toFixed(1)}</span>
            </label>
          </div>
        </details>
      )}
    </section>
  );
}
