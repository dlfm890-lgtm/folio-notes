import React, { useEffect, useState } from 'react';
import {
  X,
  Sparkles,
  Terminal,
  Mic,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  ExternalLink,
  Loader2,
  PlugZap,
} from 'lucide-react';
import { AIProvider, AISettings, DictationEngine, DictationLanguage } from '../types';
import { CLAUDE_MODELS, GEMINI_MODELS } from '../constants/presets';
import { storage } from '../utils/storage';

interface AISettingsModalProps {
  open: boolean;
  settings: AISettings;
  onClose: () => void;
  onSave: (next: Partial<AISettings>) => Promise<void>;
}

interface TestResultState {
  status: 'idle' | 'testing' | 'ok' | 'error';
  message?: string;
}

export const AISettingsModal: React.FC<AISettingsModalProps> = ({
  open,
  settings,
  onClose,
  onSave,
}) => {
  const [form, setForm] = useState<AISettings>(settings);
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showOpenAIKey, setShowOpenAIKey] = useState(false);
  const [showClaudeKey, setShowClaudeKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [geminiTest, setGeminiTest] = useState<TestResultState>({ status: 'idle' });
  const [codexTest, setCodexTest] = useState<TestResultState>({ status: 'idle' });
  const [claudeTest, setClaudeTest] = useState<TestResultState>({ status: 'idle' });

  useEffect(() => {
    if (open) {
      setForm(settings);
      setGeminiTest({ status: 'idle' });
      setCodexTest({ status: 'idle' });
      setClaudeTest({ status: 'idle' });
    }
  }, [open, settings]);

  if (!open) return null;

  const runTest = async (provider: AIProvider) => {
    const setter =
      provider === 'gemini'
        ? setGeminiTest
        : provider === 'codex'
        ? setCodexTest
        : setClaudeTest;
    setter({ status: 'testing' });
    try {
      const res = await storage.testAI(provider, {
        geminiApiKey: form.geminiApiKey.trim(),
        geminiModel: form.geminiModel,
        openaiApiKey: form.openaiApiKey.trim(),
        codexMode: form.codexMode,
        codexModel: form.codexModel.trim(),
        claudeApiKey: form.claudeApiKey.trim(),
        claudeMode: form.claudeMode,
        claudeModel: form.claudeModel.trim(),
      });
      setter({
        status: 'ok',
        message: `연결됨 (${res.modelUsed} · ${(res.ms / 1000).toFixed(1)}초)`,
      });
    } catch (err: any) {
      setter({
        status: 'error',
        message: err?.message || '연결 실패',
      });
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave({
        geminiApiKey: form.geminiApiKey.trim(),
        geminiModel: form.geminiModel,
        openaiApiKey: form.openaiApiKey.trim(),
        codexMode: form.codexMode,
        codexModel: form.codexModel.trim(),
        claudeApiKey: form.claudeApiKey.trim(),
        claudeMode: form.claudeMode,
        claudeModel: form.claudeModel.trim(),
        dictationEngine: form.dictationEngine,
        dictationLanguage: form.dictationLanguage,
        dictationCleanup: form.dictationCleanup,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9995] flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[560px] max-h-[88vh] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 font-semibold text-[15px]">
            <Sparkles size={16} className="text-blue-500" />
            <span>AI (Gemini · Codex · Claude) 및 받아쓰기 설정</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6 text-[13.5px]">
          {/* 1. Gemini Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold flex items-center gap-1.5">
                <Sparkles size={15} className="text-blue-500" />
                Gemini 연동
              </h3>
              <div className="flex items-center gap-2">
                {form.geminiApiKey || settings.detected?.hasEnvGeminiKey ? (
                  <span className="text-[11.5px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 size={13} />
                    {form.geminiApiKey ? 'API 키 입력됨' : '환경변수 감지됨'}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => storage.openExternal('https://aistudio.google.com/apikey')}
                    className="text-[11.5px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                  >
                    Google AI Studio에서 키 발급
                    <ExternalLink size={11} />
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-[12px] text-[var(--text-muted)]">
                Gemini API Key (Google AI Studio)
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type={showGeminiKey ? 'text' : 'password'}
                    value={form.geminiApiKey}
                    onFocus={(e) => {
                      if (e.currentTarget.value.includes('••••••••')) e.currentTarget.select();
                    }}
                    onChange={(e) => setForm({ ...form, geminiApiKey: e.target.value })}
                    placeholder={
                      settings.detected?.hasEnvGeminiKey
                        ? '환경변수(GEMINI_API_KEY) 사용 중 — 직접 덮어쓰려면 입력'
                        : 'AIza...'
                    }
                    className="w-full pr-9 pl-3 py-2 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 font-mono text-[12.5px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowGeminiKey((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    {showGeminiKey ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={geminiTest.status === 'testing'}
                  onClick={() => runTest('gemini')}
                  className="px-3 py-2 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[12px] font-medium flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                >
                  {geminiTest.status === 'testing' ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <PlugZap size={13} />
                  )}
                  연결 테스트
                </button>
              </div>
              {geminiTest.status === 'ok' && (
                <div className="text-[12px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 size={13} />
                  {geminiTest.message}
                </div>
              )}
              {geminiTest.status === 'error' && (
                <div className="text-[12px] text-rose-500 flex items-start gap-1">
                  <AlertCircle size={13} className="mt-0.5 shrink-0" />
                  <span>{geminiTest.message}</span>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] text-[var(--text-muted)]">기본 Gemini 모델</label>
              <input type="text" list="gemini-model-ids"
                aria-label="기본 Gemini 모델"
                value={form.geminiModel}
                onChange={(e) => setForm({ ...form, geminiModel: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 text-[13px]"
              />
              <datalist id="gemini-model-ids">
                {GEMINI_MODELS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
              </datalist>
            </div>
          </section>

          <hr className="border-[var(--border-subtle)]" />

          {/* 2. Codex Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold flex items-center gap-1.5">
                <Terminal size={15} className="text-emerald-500" />
                Codex 연동
              </h3>
              <div className="flex items-center gap-2">
                {settings.detected?.codexPath ? (
                  <span className="text-[11.5px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 size={13} /> 로컬 Codex CLI 감지됨
                  </span>
                ) : (
                  <span className="text-[11.5px] text-amber-500 flex items-center gap-1">
                    <AlertCircle size={13} /> CLI 미감지
                  </span>
                )}
                <button
                  type="button"
                  disabled={codexTest.status === 'testing'}
                  onClick={() => runTest('codex')}
                  className="px-2.5 py-1 rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[11.5px] font-medium flex items-center gap-1 disabled:opacity-50"
                >
                  {codexTest.status === 'testing' ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <PlugZap size={12} />
                  )}
                  연결 테스트
                </button>
              </div>
            </div>

            {codexTest.status === 'ok' && (
              <div className="text-[12px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 size={13} />
                {codexTest.message}
              </div>
            )}
            {codexTest.status === 'error' && (
              <div className="text-[12px] text-rose-500 flex items-start gap-1">
                <AlertCircle size={13} className="mt-0.5 shrink-0" />
                <span>{codexTest.message}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setForm({ ...form, codexMode: 'cli' })}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  form.codexMode === 'cli'
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <div className="font-medium text-[13px]">로컬 Codex CLI (추천)</div>
                <div className="text-[11.5px] text-[var(--text-muted)] mt-0.5 truncate">
                  {settings.detected?.codexPath || '설치된 codex 명령어 실행'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setForm({ ...form, codexMode: 'api' })}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  form.codexMode === 'api'
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <div className="font-medium text-[13px]">OpenAI API 키</div>
                <div className="text-[11.5px] text-[var(--text-muted)] mt-0.5">
                  직접 API 호출 (Whisper 겸용)
                </div>
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] text-[var(--text-muted)]">
                OpenAI API Key {form.codexMode === 'cli' ? '(선택 · Whisper 받아쓰기용)' : '(필수)'}
              </label>
              <div className="relative">
                <input
                  type={showOpenAIKey ? 'text' : 'password'}
                  value={form.openaiApiKey}
                  onFocus={(e) => {
                    if (e.currentTarget.value.includes('••••••••')) e.currentTarget.select();
                  }}
                  onChange={(e) => setForm({ ...form, openaiApiKey: e.target.value })}
                  placeholder={
                    settings.detected?.hasEnvOpenAIKey
                      ? '환경변수(OPENAI_API_KEY) 사용 중'
                      : 'sk-...'
                  }
                  className="w-full pr-9 pl-3 py-2 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 font-mono text-[12.5px]"
                />
                <button
                  type="button"
                  onClick={() => setShowOpenAIKey((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {showOpenAIKey ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] text-[var(--text-muted)]">
                Codex 모델 오버라이드 (비워두면 기본 모델 사용)
              </label>
              <input
                type="text"
                value={form.codexModel}
                onChange={(e) => setForm({ ...form, codexModel: e.target.value })}
                placeholder={
                  form.codexMode === 'cli'
                    ? '예: gpt-6.2-sol, gpt-6.3-astra (비워두면 CLI 기본값)'
                    : '예: gpt-6.2-sol (비워두면 기본값)'
                }
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 text-[12.5px]"
              />
            </div>
          </section>

          <hr className="border-[var(--border-subtle)]" />

          {/* 3. Claude Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold flex items-center gap-1.5">
                <span className="text-[14px]">🟠</span>
                Claude 연동
              </h3>
              <div className="flex items-center gap-2">
                {settings.detected?.claudePath ? (
                  <span className="text-[11.5px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 size={13} /> 로컬 Claude CLI 감지됨
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => storage.openExternal('https://console.anthropic.com/settings/keys')}
                    className="text-[11.5px] text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1"
                  >
                    Anthropic 키 발급
                    <ExternalLink size={11} />
                  </button>
                )}
                <button
                  type="button"
                  disabled={claudeTest.status === 'testing'}
                  onClick={() => runTest('claude')}
                  className="px-2.5 py-1 rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[11.5px] font-medium flex items-center gap-1 disabled:opacity-50"
                >
                  {claudeTest.status === 'testing' ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <PlugZap size={12} />
                  )}
                  연결 테스트
                </button>
              </div>
            </div>

            {claudeTest.status === 'ok' && (
              <div className="text-[12px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 size={13} />
                {claudeTest.message}
              </div>
            )}
            {claudeTest.status === 'error' && (
              <div className="text-[12px] text-rose-500 flex items-start gap-1">
                <AlertCircle size={13} className="mt-0.5 shrink-0" />
                <span>{claudeTest.message}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setForm({ ...form, claudeMode: 'api' })}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  form.claudeMode === 'api'
                    ? 'border-amber-500 bg-amber-500/10'
                    : 'border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <div className="font-medium text-[13px]">Anthropic API 키</div>
                <div className="text-[11.5px] text-[var(--text-muted)] mt-0.5">
                  직접 Claude API 호출
                </div>
              </button>

              <button
                type="button"
                onClick={() => setForm({ ...form, claudeMode: 'cli' })}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  form.claudeMode === 'cli'
                    ? 'border-amber-500 bg-amber-500/10'
                    : 'border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <div className="font-medium text-[13px]">로컬 Claude Code CLI</div>
                <div className="text-[11.5px] text-[var(--text-muted)] mt-0.5 truncate">
                  {settings.detected?.claudePath || '설치된 claude 명령어 실행'}
                </div>
              </button>
            </div>

            {form.claudeMode === 'api' && (
              <div className="space-y-1.5">
                <label className="block text-[12px] text-[var(--text-muted)]">
                  Anthropic API Key
                </label>
                <div className="relative">
                  <input
                    type={showClaudeKey ? 'text' : 'password'}
                    value={form.claudeApiKey || ''}
                    onFocus={(e) => {
                      if (e.currentTarget.value.includes('••••••••')) e.currentTarget.select();
                    }}
                    onChange={(e) => setForm({ ...form, claudeApiKey: e.target.value })}
                    placeholder={
                      settings.detected?.hasEnvClaudeKey
                        ? '환경변수(ANTHROPIC_API_KEY) 사용 중'
                        : 'sk-ant-...'
                    }
                    className="w-full pr-9 pl-3 py-2 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 font-mono text-[12.5px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowClaudeKey((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    {showClaudeKey ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-[12px] text-[var(--text-muted)]">기본 Claude 모델</label>
              <input type="text" list="claude-model-ids"
                aria-label="기본 Claude 모델"
                value={form.claudeModel}
                onChange={(e) => setForm({ ...form, claudeModel: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 text-[13px]"
              />
              <datalist id="claude-model-ids">
                {CLAUDE_MODELS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
              </datalist>
            </div>
          </section>

          <hr className="border-[var(--border-subtle)]" />

          {/* 4. Dictation Section */}
          <section className="space-y-3">
            <h3 className="font-semibold flex items-center gap-1.5">
              <Mic size={15} className="text-rose-500" />
              음성 받아쓰기 설정 <span className="dictation-beta">베타</span>
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              음성은 선택한 인식 서비스로 전송됩니다. 여러 사람이 동시에 말하면 내용이나 화자 구분이 부정확할 수 있습니다.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-[12px] text-[var(--text-muted)]">음성 인식 엔진</label>
                <select
                  value={form.dictationEngine}
                  onChange={(e) =>
                    setForm({ ...form, dictationEngine: e.target.value as DictationEngine })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 text-[13px]"
                >
                  <option value="gemini" className="bg-[var(--bg-elevated)]">
                    Gemini 실시간 받아쓰기 (추천)
                  </option>
                  <option value="openai" className="bg-[var(--bg-elevated)]">
                    OpenAI Whisper 실시간 받아쓰기
                  </option>
                  {!storage.isElectron() && (
                    <option value="browser" className="bg-[var(--bg-elevated)]">
                      실시간 브라우저 음성인식 (웹 전용)
                    </option>
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[12px] text-[var(--text-muted)]">기본 인식 언어</label>
                <select
                  value={form.dictationLanguage}
                  onChange={(e) =>
                    setForm({ ...form, dictationLanguage: e.target.value as DictationLanguage })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 text-[13px]"
                >
                  <option value="ko-KR" className="bg-[var(--bg-elevated)]">
                    한국어 (ko-KR)
                  </option>
                  <option value="en-US" className="bg-[var(--bg-elevated)]">
                    English (en-US)
                  </option>
                  <option value="auto" className="bg-[var(--bg-elevated)]">
                    자동 감지 (한/영 혼합)
                  </option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 cursor-pointer text-[13px]">
              <input
                type="checkbox"
                checked={form.dictationCleanup}
                onChange={(e) => setForm({ ...form, dictationCleanup: e.target.checked })}
                className="w-4 h-4 rounded accent-blue-500"
              />
              <span>받아쓰기 시 추임새 제거 및 문장부호·띄어쓰기 자동 정리 (Gemini)</span>
            </label>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg text-[13px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
          >
            취소
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-4 py-1.5 rounded-lg text-[13px] font-medium bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
          >
            {saving ? '저장 중...' : '설정 저장'}
          </button>
        </div>
      </div>
    </div>
  );
};
