import { describe, expect, it } from 'vitest';
import { createDefaultAiSettings } from '../data/defaults';
import {
  buildChatCompletionBody,
  decodeModelValue,
  encodeModelValue,
  getEnabledModelOptions,
  isProviderReady,
} from '../utils/ai';

describe('ai provider configuration', () => {
  it('encodes and decodes provider/model identifiers', () => {
    const val = encodeModelValue('openrouter', 'anthropic/claude-sonnet-4');
    expect(val).toBe('openrouter::anthropic/claude-sonnet-4');
    expect(decodeModelValue(val)).toEqual({
      providerId: 'openrouter',
      modelId: 'anthropic/claude-sonnet-4',
    });
  });

  it('requires API key for remote endpoints and allows local Ollama without key', () => {
    const ai = createDefaultAiSettings();
    const openai = ai.providers.find((p) => p.id === 'openai')!;
    const ollama = ai.providers.find((p) => p.id === 'ollama')!;

    expect(isProviderReady(openai)).toBe(false);
    expect(isProviderReady(ollama)).toBe(true);

    openai.apiKey = 'sk-test-123';
    openai.selectedModels = ['gpt-4o', 'gpt-4o-mini'];
    ollama.selectedModels = ['llama3.2'];

    const options = getEnabledModelOptions(ai);
    expect(options.map((o) => o.modelId)).toEqual(['gpt-4o', 'gpt-4o-mini', 'llama3.2']);
  });

  it('omits reasoning_effort on default and sets it for low/medium/high', () => {
    const defBody = buildChatCompletionBody({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: 'hi' }],
      thinkingLevel: 'default',
    });
    expect(defBody).not.toHaveProperty('reasoning_effort');

    const highBody = buildChatCompletionBody({
      model: 'o3-mini',
      messages: [{ role: 'user', content: 'hi' }],
      thinkingLevel: 'high',
    });
    expect(highBody.reasoning_effort).toBe('high');
  });
});
