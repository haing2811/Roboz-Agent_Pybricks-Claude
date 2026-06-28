/**
 * Provider factory
 * Returns the appropriate provider instance for the given type,
 * with env-based configuration for provider-specific settings.
 */

import type { ProviderType } from '../types/index.js';
import { BaseProvider } from './BaseProvider.js';
import { ClaudeProvider } from './ClaudeProvider.js';
import { OpenAIProvider } from './OpenAIProvider.js';
import { OllamaProvider } from './OllamaProvider.js';
import { LocalProxyProvider } from './LocalProxyProvider.js';
import { NvidiaNIMProvider } from './NvidiaNIMProvider.js';

export function getProvider(type: ProviderType): BaseProvider {
  switch (type) {
    case 'claude':
      return new ClaudeProvider();
    case 'openai':
      return new OpenAIProvider();
    case 'ollama':
      return new OllamaProvider();
    case 'localproxy':
      return new LocalProxyProvider();
    case 'nvim':
      // Allow env-based overrides so users can change model/temp/reasoning via .env
      return new NvidiaNIMProvider({
        apiKey: process.env.NVIDIA_API_KEY || process.env.NVIDIA_NIM_API_KEY,
        model: process.env.NVIDIA_NIM_MODEL || 'nvidia/nemotron-3-super-120b-a12b',
        temperature: process.env.NVIDIA_NIM_TEMPERATURE ? parseFloat(process.env.NVIDIA_NIM_TEMPERATURE) : 1,
        topP: process.env.NVIDIA_NIM_TOP_P ? parseFloat(process.env.NVIDIA_NIM_TOP_P) : 0.95,
        maxTokens: process.env.NVIDIA_NIM_MAX_TOKENS ? parseInt(process.env.NVIDIA_NIM_MAX_TOKENS) : 16384,
        reasoningBudget: process.env.NVIDIA_NIM_REASONING_BUDGET ? parseInt(process.env.NVIDIA_NIM_REASONING_BUDGET) : 16384,
        enableThinking: process.env.NVIDIA_NIM_ENABLE_THINKING !== 'false',
      });
    default:
      throw new Error(`Unknown provider type: ${type}`);
  }
}
