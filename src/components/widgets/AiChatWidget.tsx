import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowUp, Square, Trash2 } from 'lucide-react';
import type { AiChatConfig, AiSettings, AiThinkingLevel } from '../../types';
import {
  decodeModelValue,
  encodeModelValue,
  getEnabledModelOptions,
  streamChatCompletion,
  type ChatMessage,
} from '../../utils/ai';

interface AiChatWidgetProps {
  config: AiChatConfig;
  aiSettings: AiSettings;
}

export function AiChatWidget({ config, aiSettings }: AiChatWidgetProps) {
  const modelOptions = useMemo(() => getEnabledModelOptions(aiSettings), [aiSettings]);
  const defaultValue = useMemo(() => {
    if (aiSettings.defaultProviderId && aiSettings.defaultModel) {
      const candidate = encodeModelValue(
        aiSettings.defaultProviderId,
        aiSettings.defaultModel,
      );
      if (modelOptions.some((o) => o.value === candidate)) {
        return candidate;
      }
    }
    return modelOptions[0]?.value ?? '';
  }, [aiSettings.defaultProviderId, aiSettings.defaultModel, modelOptions]);

  const [selectedValue, setSelectedValue] = useState(defaultValue);
  const [thinkingLevel, setThinkingLevel] = useState<AiThinkingLevel>(
    aiSettings.defaultThinkingLevel ?? 'default',
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [prompt, setPrompt] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!selectedValue || !modelOptions.some((o) => o.value === selectedValue)) {
      setSelectedValue(defaultValue);
    }
  }, [defaultValue, modelOptions, selectedValue]);

  useEffect(() => {
    setThinkingLevel(aiSettings.defaultThinkingLevel ?? 'default');
  }, [aiSettings.defaultThinkingLevel]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, streaming]);

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (streaming) {
      handleStop();
      return;
    }

    const text = prompt.trim();
    if (!text) return;

    const decoded = decodeModelValue(selectedValue);
    const provider = decoded
      ? aiSettings.providers.find((p) => p.id === decoded.providerId)
      : undefined;

    if (!decoded || !provider) {
      setError('Configure an API key and select models in Global Settings (Shift+E).');
      return;
    }

    const nextHistory: ChatMessage[] = [...messages, { role: 'user', content: text }];
    setMessages([...nextHistory, { role: 'assistant', content: '' }]);
    setPrompt('');
    setError(null);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamChatCompletion({
        provider,
        model: decoded.modelId,
        messages: nextHistory,
        systemPrompt: config.systemPrompt,
        thinkingLevel,
        signal: controller.signal,
        onDelta: (chunk) => {
          setMessages((prev) => {
            if (prev.length === 0) return prev;
            const copy = [...prev];
            const last = copy[copy.length - 1];
            if (last?.role === 'assistant') {
              copy[copy.length - 1] = { ...last, content: last.content + chunk };
            }
            return copy;
          });
        },
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : 'Request failed');
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.role === 'assistant' && !last.content) {
            return prev.slice(0, -1);
          }
          return prev;
        });
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  return (
    <div className="aichat-widget">
      <div className="aichat-header">
        <span className="widget-subtle-title">{config.title || 'AI Chat'}</span>
        <div className="aichat-header-right">
          <select
            className="aichat-thinking-select"
            value={thinkingLevel}
            disabled={streaming}
            onChange={(e) => setThinkingLevel(e.target.value as AiThinkingLevel)}
            aria-label="Thinking level"
            title="Thinking level"
          >
            <option value="default">Think: Default</option>
            <option value="low">Think: Low</option>
            <option value="medium">Think: Medium</option>
            <option value="high">Think: High</option>
          </select>
          {messages.length > 0 && !streaming && (
            <button
              type="button"
              className="subtle-icon-btn"
              onClick={() => {
                setMessages([]);
                setError(null);
              }}
              aria-label="Clear chat"
              title="Clear chat"
            >
              <Trash2 size={12} strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      <div ref={listRef} className="aichat-messages">
        {messages.length === 0 && !error ? (
          <div className="widget-empty-hint">
            {modelOptions.length === 0
              ? 'Add an API key & select models in Shift+E → Global Settings'
              : 'Ask anything'}
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div key={idx} className={`aichat-msg is-${msg.role}`}>
              <div className="aichat-bubble">
                {msg.content || (streaming && idx === messages.length - 1 ? '…' : '')}
              </div>
            </div>
          ))
        )}
        {error && <div className="aichat-error">{error}</div>}
      </div>

      <form onSubmit={(e) => void handleSend(e)} className="aichat-input-bar">
        <input
          type="text"
          className="aichat-input"
          placeholder={modelOptions.length === 0 ? 'Configure models in Settings...' : 'Ask...'}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <select
          className="aichat-model-select"
          value={selectedValue}
          disabled={modelOptions.length === 0 || streaming}
          onChange={(e) => setSelectedValue(e.target.value)}
          aria-label="Select AI model"
        >
          {modelOptions.length === 0 ? (
            <option value="">No models</option>
          ) : (
            modelOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.modelId}
              </option>
            ))
          )}
        </select>
        <button
          type="submit"
          className="aichat-send-btn"
          disabled={!streaming && (!prompt.trim() || modelOptions.length === 0)}
          aria-label={streaming ? 'Stop' : 'Send'}
          title={streaming ? 'Stop' : 'Send'}
        >
          {streaming ? (
            <Square size={12} strokeWidth={1.7} />
          ) : (
            <ArrowUp size={13} strokeWidth={1.7} />
          )}
        </button>
      </form>
    </div>
  );
}
