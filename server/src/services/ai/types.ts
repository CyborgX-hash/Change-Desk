import { z } from 'zod';

export const aiDepartmentSchema = z.enum(['Marketing', 'Sales']);

export const aiChangeItemSchema = z.object({
  field: z.string().trim().min(1).max(160),
  oldValue: z.string().trim().min(1).max(1000),
  newValue: z.string().trim().min(1).max(1000),
  oldEvidence: z.string().trim().max(2000),
  newEvidence: z.string().trim().max(2000),
  affectedDepartments: z.array(aiDepartmentSchema).min(1).max(2),
  suggestedAction: z.string().trim().min(3).max(600),
  confidence: z.number().min(0).max(1),
  impactType: z.enum(['explicit', 'inferred'])
});

export const aiComparisonPayloadSchema = z.object({
  changes: z.array(aiChangeItemSchema).max(100),
  unchangedItems: z.array(z.string().trim().min(1).max(300)).max(100).default([])
});

export type AIChangeItem = z.infer<typeof aiChangeItemSchema>;
export type AIComparisonPayload = z.infer<typeof aiComparisonPayloadSchema>;

export interface AIComparisonInput {
  projectName: string;
  documentTitle: string;
  fromVersionNumber: number;
  fromText: string;
  toVersionNumber: number;
  toText: string;
}

export interface AIComparisonResult {
  provider: string;
  model: string;
  payload: AIComparisonPayload;
  promptTokens: number | null;
  completionTokens: number | null;
}

export interface AIProvider {
  readonly name: string;
  readonly model: string;
  compareDocuments(input: AIComparisonInput): Promise<AIComparisonResult>;
}

/**
 * JSON Schema passed to xAI Grok Responses API (`text.format.type: "json_schema"`)
 * or Chat Completions API (`response_format`).
 */
export const AI_COMPARISON_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['changes', 'unchangedItems'],
  properties: {
    changes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'field',
          'oldValue',
          'newValue',
          'oldEvidence',
          'newEvidence',
          'affectedDepartments',
          'suggestedAction',
          'confidence',
          'impactType'
        ],
        properties: {
          field: { type: 'string' },
          oldValue: { type: 'string' },
          newValue: { type: 'string' },
          oldEvidence: { type: 'string' },
          newEvidence: { type: 'string' },
          affectedDepartments: {
            type: 'array',
            items: { type: 'string', enum: ['Marketing', 'Sales'] },
            minItems: 1
          },
          suggestedAction: { type: 'string' },
          confidence: { type: 'number', minimum: 0, maximum: 1 },
          impactType: { type: 'string', enum: ['explicit', 'inferred'] }
        }
      }
    },
    unchangedItems: {
      type: 'array',
      items: { type: 'string' }
    }
  }
} as const;
