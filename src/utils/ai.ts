import type { AiProviderProfile, AiSettings, AiThinkingLevel } from '../types';

export interface AiModelOption {
  value: string; // `${providerId}::${modelId}`
  providerId: string;
  providerName: string;
  modelId: string;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function encodeModelValue(providerId: string, modelId: string): string {
  return `${providerId}::${modelId}`;
}

export function decodeModelValue(
  value: string,
): { providerId: string; modelId: string } | null {
  const sep = value.indexOf('::');
  if (sep <= 0) return null;
  return {
    providerId: value.slice(0, sep),
    modelId: value.slice(sep + 2),
  };
}

function isLocalEndpoint(baseUrl: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?(\/|$)/i.test(
    baseUrl.trim(),
  );
}

export function isProviderReady(provider: AiProviderProfile): boolean {
  const base = normalizeBaseUrl(provider.baseUrl);
  if (!base) return false;
  return Boolean(provider.apiKey.trim()) || isLocalEndpoint(base);
}

export function getEnabledModelOptions(ai: AiSettings): AiModelOption[] {
  const options: AiModelOption[] = [];
  for (const provider of ai.providers) {
    if (!isProviderReady(provider)) continue;
    for (const modelId of provider.selectedModels) {
      if (!modelId.trim()) continue;
      options.push({
        value: encodeModelValue(provider.id, modelId),
        providerId: provider.id,
        providerName: provider.name,
        modelId,
      });
    }
  }
  return options;
}

export async function fetchProviderModels(provider: AiProviderProfile): Promise<string[]> {
  const base = normalizeBaseUrl(provider.baseUrl);
  if (!base) {
    throw new Error('Base URL is required to fetch models.');
  }

  const headers: Record<string, string> = {};
  if (provider.apiKey.trim()) {
    headers.Authorization = `Bearer ${provider.apiKey.trim()}`;
  }

  const res = await fetch(`${base}/models`, { headers });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}${errText ? `: ${errText.slice(0, 120)}` : ''}`);
  }

  const json = (await res.json()) as {
    data?: Array<{ id?: string }>;
    models?: Array<{ id?: string; name?: string }>;
  };

  const rawList = Array.isArray(json.data)
    ? json.data.map((m) => m.id)
    : Array.isArray(json.models)
      ? json.models.map((m) => m.id ?? m.name)
      : [];

  const clean = Array.from(
    new Set(rawList.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)),
  ).sort((a, b) => a.localeCompare(b));

  return clean;
}

export function buildChatCompletionBody(params: {
  model: string;
  messages: ChatMessage[];
  systemPrompt?: string;
  thinkingLevel?: AiThinkingLevel;
}): Record<string, unknown> {
  const fullMessages: ChatMessage[] = params.systemPrompt?.trim()
    ? [{ role: 'system', content: params.systemPrompt.trim() }, ...params.messages]
    : params.messages;

  const body: Record<string, unknown> = {
    model: params.model,
    messages: fullMessages,
    stream: true,
  };

  if (params.thinkingLevel && params.thinkingLevel !== 'default') {
    body.reasoning_effort = params.thinkingLevel;
  }

  return body;
}

export async function streamChatCompletion(params: {
  provider: AiProviderProfile;
  model: string;
  messages: ChatMessage[];
  systemPrompt?: string;
  thinkingLevel?: AiThinkingLevel;
  signal?: AbortSignal;
  onDelta: (chunk: string) => void;
}): Promise<string> {
  const base = normalizeBaseUrl(params.provider.baseUrl);
  if (!base) {
    throw new Error('Provider base URL is not configured.');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.provider.apiKey.trim()) {
    headers.Authorization = `Bearer ${params.provider.apiKey.trim()}`;
  }

  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers,
    signal: params.signal,
    body: JSON.stringify(
      buildChatCompletionBody({
        model: params.model,
        messages: params.messages,
        systemPrompt: params.systemPrompt,
        thinkingLevel: params.thinkingLevel,
      }),
    ),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 180)}` : ''}`);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream') || !res.body) {
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = json.choices?.[0]?.message?.content ?? '';
    if (text) params.onDelta(text);
    return text;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;

      try {
        const parsed = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
        };
        const delta =
          parsed.choices?.[0]?.delta?.content ??
          parsed.choices?.[0]?.message?.content ??
          '';
        if (delta) {
          fullText += delta;
          params.onDelta(delta);
        }
      } catch {
        // Ignore partial or non-JSON SSE keepalives
      }
    }
  }

  return fullText;
}
