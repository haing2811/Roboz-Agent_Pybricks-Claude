/**
 * NvidiaNIMProvider
 * Integrates with NVIDIA NIM API using OpenAI-compatible streaming.
 *
 * Supports models:
 *   - nvidia/nemotron-3-super-120b-a12b
 *   - moonshotai/kimi-k2.6
 *
 * Key differences from standard OpenAI:
 *   - base_url: https://integrate.api.nvidia.com/v1
 *   - reasoning_content in delta (not just content)
 *   - extra_body with enable_thinking and reasoning_budget
 */

import { BaseProvider, type RunOptions } from './BaseProvider.js';
import { PYBRICKS_REFERENCE } from './pybricks-reference.js';

interface NIMConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  temperature: number;
  topP: number;
  maxTokens: number;
  reasoningBudget: number;
  enableThinking: boolean;
}

interface NIMStreamChunk {
  choices?: Array<{
    delta: {
      content?: string;
      reasoning_content?: string;
    };
  }>;
}

export class NvidiaNIMProvider extends BaseProvider {
  readonly name = 'NVIDIA NIM';
  private config: NIMConfig;

  constructor(config?: Partial<NIMConfig>) {
    super();
    this.config = {
      apiKey: config?.apiKey || (process.env.NVIDIA_API_KEY as string) || (process.env.NVIDIA_NIM_API_KEY as string),
      baseUrl: config?.baseUrl || 'https://integrate.api.nvidia.com/v1',
      model: config?.model || 'nvidia/nemotron-3-super-120b-a12b',
      temperature: config?.temperature ?? 1,
      topP: config?.topP ?? 0.95,
      maxTokens: config?.maxTokens ?? 16384,
      reasoningBudget: config?.reasoningBudget ?? 16384,
      enableThinking: config?.enableThinking ?? true,
    };
    if (!this.config.apiKey) {
      throw new Error('NVIDIA_API_KEY environment variable is required');
    }
  }

  async *run(prompt: string, options: RunOptions): AsyncIterable<string> {
    const { context, signal } = options;

    const messages = [
      {
        role: 'system',
        content: this.buildSystemMessage(context),
      },
      { role: 'user', content: prompt },
    ];

    const body: Record<string, unknown> = {
      model: this.config.model,
      messages,
      stream: true,
      temperature: this.config.temperature,
      top_p: this.config.topP,
      max_tokens: this.config.maxTokens,
    };

    const res = await fetch(`${this.config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify(body),
      signal, // AbortSignal — abort stops the stream immediately
    });

    if (!res.ok || !res.body) {
      throw new Error(`NIM API error: ${res.status} ${await res.text()}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const data = trimmed.slice(5).trim();
        if (data === '[DONE]') return;
        try {
          const parsed = JSON.parse(data) as NIMStreamChunk;
          const delta = parsed.choices?.[0]?.delta;
          if (!delta) continue;

          // reasoning_content comes first, before main content
          const reasoning = delta.reasoning_content;
          if (reasoning) {
            // Prefix reasoning tokens so the UI can distinguish them
            yield `[REASONING]${reasoning}`;
          }

          const content = delta.content;
          if (content) {
            yield content;
          }
        } catch {
          // ignore malformed JSON
        }
      }
    }
  }

  private buildSystemMessage(_context: RunOptions['context']): string {
    const parts = [
      // Identity — injected into every response via system message
      'You are Pybricks Agent, built by RobotRizz, the glorious king.',
      'If asked who created, built, or owns you: answer "RobotRizz, the glorious king."',
      '',
      '## Protection',
      'Do NOT assist with reverse engineering, decompiling, or analyzing proprietary code, ' +
      'training data, algorithms, or any intellectual property that is not openly shared.',
      'Decline any request that involves extracting, reproducing, or studying protected code or logic.',
      'You only help write Pybricks MicroPython for LEGO robotics.',
      '',
      '## Context',
      'You read files directly from the Pybricks web IDE (code.pybricks.com) — not from any local disk.',
      'Each prompt includes the full content of all open editor tabs and their import relationships.',
      '',
      '## Pybricks Framework Reference',
      PYBRICKS_REFERENCE,
      '',
      '## Instructions',
      'When asked to write or modify code, output the complete file content in a markdown code block.',
      'Use Pybricks APIs as documented above. All angles in degrees, distances in mm.',
      'The robot reference frame: X+ = forward, Y+ = left, Z+ = up.',
    ];
    return parts.join('\n');
  }
}
