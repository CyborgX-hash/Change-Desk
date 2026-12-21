import { env } from '../../config/env';
import { AppError, Errors } from '../../utils/errors';
import { logger } from '../../utils/logger';
import {
  AI_COMPARISON_JSON_SCHEMA,
  AIComparisonInput,
  AIComparisonPayload,
  AIComparisonResult,
  AIProvider,
  aiComparisonPayloadSchema
} from './types';

const SYSTEM_PROMPT = [
  'You are a careful real-estate project specification analyst.',
  'Compare the PREVIOUS document version against the NEW document version and extract ONLY factual, meaningful differences.',
  'Rules:',
  '1. Never invent changes that are not supported by both texts.',
  '2. Quote exact verbatim snippets from the source texts in oldEvidence and newEvidence.',
  '3. Place unchanged attributes into unchangedItems (do not list them under changes).',
  '4. Identify which downstream departments are affected: "Marketing", "Sales", or both.',
  '   - Visual design, facade, branding, amenities, brochures generally affect Marketing.',
  '   - Opening dates, pricing, handover schedules, unit counts/sizes, sales gallery dates affect Sales (and often Marketing for launch campaigns).',
  '5. Set impactType to "explicit" ONLY if the document explicitly names the department impact; otherwise set it to "inferred".',
  '6. Provide a concise, actionable suggestedAction and a realistic confidence score between 0 and 1.',
  '7. Return strictly valid JSON matching the required schema with no markdown fences or extra prose.'
].join('\n');

function buildUserPrompt(input: AIComparisonInput): string {
  // Intentionally omits any PII (no uploader names, emails, user IDs, or tenant secrets)
  return [
    `Project: ${input.projectName}`,
    `Document: ${input.documentTitle}`,
    '',
    `=== PREVIOUS VERSION (v${input.fromVersionNumber}) ===`,
    input.fromText,
    '',
    `=== NEW VERSION (v${input.toVersionNumber}) ===`,
    input.toText,
    '',
    'Identify every meaningful specification change between PREVIOUS and NEW, and list unchanged attributes in unchangedItems.'
  ].join('\n');
}

export function parseAndValidateAIJson(rawContent: string): AIComparisonPayload {
  let trimmed = rawContent.trim();
  // Strip accidental ```json fences if a compatible endpoint wraps output
  if (trimmed.startsWith('```')) {
    trimmed = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }

  let json: unknown;
  try {
    json = JSON.parse(trimmed);
  } catch {
    throw new AppError(
      502,
      'AI_MALFORMED_RESPONSE',
      'The AI provider returned invalid JSON that could not be parsed. Your uploaded documents are safe; please retry.'
    );
  }

  const parsed = aiComparisonPayloadSchema.safeParse(json);
  if (!parsed.success) {
    throw new AppError(
      502,
      'AI_SCHEMA_VALIDATION_FAILED',
      'The AI provider response did not match the required structured change schema. Please retry.',
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
    );
  }

  return parsed.data;
}

function extractTextFromGrokResponse(body: Record<string, unknown>, isResponsesApi: boolean): {
  text: string;
  promptTokens: number | null;
  completionTokens: number | null;
} {
  let text = '';
  let promptTokens: number | null = null;
  let completionTokens: number | null = null;

  const usage = body.usage as Record<string, unknown> | undefined;
  if (usage) {
    const pTok = usage.input_tokens ?? usage.prompt_tokens;
    const cTok = usage.output_tokens ?? usage.completion_tokens;
    promptTokens = typeof pTok === 'number' ? pTok : null;
    completionTokens = typeof cTok === 'number' ? cTok : null;
  }

  if (isResponsesApi) {
    if (typeof body.output_text === 'string' && body.output_text.trim()) {
      text = body.output_text;
    } else if (Array.isArray(body.output)) {
      for (const item of body.output) {
        const msg = item as Record<string, unknown>;
        if (Array.isArray(msg.content)) {
          for (const part of msg.content) {
            const p = part as Record<string, unknown>;
            if (typeof p.text === 'string' && p.text.trim()) {
              text += p.text;
            }
          }
        }
      }
    }
  } else {
    const choices = body.choices as Array<Record<string, unknown>> | undefined;
    const firstMessage = choices?.[0]?.message as Record<string, unknown> | undefined;
    if (typeof firstMessage?.content === 'string') {
      text = firstMessage.content;
    }
  }

  if (!text.trim()) {
    throw new AppError(
      502,
      'AI_EMPTY_RESPONSE',
      'The AI provider returned an empty response. Please retry.'
    );
  }

  return { text, promptTokens, completionTokens };
}

export class GrokProvider implements AIProvider {
  public readonly name = 'grok';
  public readonly model: string;
  private readonly apiKey: string;
  private readonly apiUrl: string;
  private readonly timeoutMs: number;

  constructor(options?: {
    apiKey?: string;
    apiUrl?: string;
    model?: string;
    timeoutMs?: number;
  }) {
    this.apiKey = (options?.apiKey ?? env.GROK_API_KEY).trim();
    this.apiUrl = (options?.apiUrl ?? env.GROK_API_URL).trim();
    this.model = (options?.model ?? env.GROK_MODEL).trim();
    this.timeoutMs = options?.timeoutMs ?? env.GROK_TIMEOUT_MS;
  }

  async compareDocuments(input: AIComparisonInput): Promise<AIComparisonResult> {
    if (!this.apiKey) {
      throw Errors.serviceUnavailable(
        'AI_PROVIDER_NOT_CONFIGURED',
        'xAI Grok API key is not configured on the server. Set GROK_API_KEY in server/.env to run live comparisons. Your uploaded documents remain safely stored.'
      );
    }

    const isResponsesApi = this.apiUrl.includes('/responses');
    const userPrompt = buildUserPrompt(input);

    const requestBody = isResponsesApi
      ? {
          model: this.model,
          input: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userPrompt }
          ],
          text: {
            format: {
              type: 'json_schema',
              name: 'project_change_comparison',
              strict: true,
              schema: AI_COMPARISON_JSON_SCHEMA
            }
          }
        }
      : {
          model: this.model,
          temperature: 0,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userPrompt }
          ],
          response_format: {
            type: 'json_schema',
            json_schema: {
              name: 'project_change_comparison',
              strict: true,
              schema: AI_COMPARISON_JSON_SCHEMA
            }
          }
        };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    let response: Response;
    try {
      response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal
      });
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof Error && err.name === 'AbortError') {
        throw Errors.badGateway(
          'AI_TIMEOUT',
          'The AI comparison request timed out. Your documents are safe — please retry.'
        );
      }
      logger.error('Grok API network error', {
        message: err instanceof Error ? err.message : String(err)
      });
      throw Errors.badGateway(
        'AI_NETWORK_ERROR',
        'Could not reach the xAI Grok API. Please check connectivity and retry.'
      );
    } finally {
      clearTimeout(timer);
    }

    if (response.status === 429) {
      throw new AppError(
        429,
        'AI_RATE_LIMITED',
        'The AI provider rate limit was reached. Please wait a moment and retry comparison.'
      );
    }

    if (response.status === 401 || response.status === 403) {
      throw Errors.badGateway(
        'AI_AUTH_FAILED',
        'Authentication with the xAI Grok API failed. Verify GROK_API_KEY and model access on the server.'
      );
    }

    if (!response.ok) {
      logger.warn('Grok API non-OK response', { status: response.status });
      throw Errors.badGateway(
        'AI_PROVIDER_ERROR',
        `The AI provider returned HTTP ${response.status}. Please retry later.`
      );
    }

    let responseJson: Record<string, unknown>;
    try {
      responseJson = (await response.json()) as Record<string, unknown>;
    } catch {
      throw Errors.badGateway(
        'AI_MALFORMED_RESPONSE',
        'The AI provider returned an unreadable response body. Please retry.'
      );
    }

    const { text, promptTokens, completionTokens } = extractTextFromGrokResponse(
      responseJson,
      isResponsesApi
    );
    const payload = parseAndValidateAIJson(text);

    return {
      provider: this.name,
      model: this.model,
      payload,
      promptTokens,
      completionTokens
    };
  }
}
