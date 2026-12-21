import { describe, it, expect, vi, afterEach } from 'vitest';
import { GrokProvider, parseAndValidateAIJson } from '../../src/services/ai/grok.provider';
import {
  computeChangeFingerprint,
  evaluateEvidenceGrounding,
  verifyEvidenceInSource
} from '../../src/services/ai/evidence';
import {
  resolveSafeStoragePath,
  sanitizeDisplayFilename,
  validateAndExtractBuffer
} from '../../src/utils/fileSecurity';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AI response parsing & schema validation', () => {
  it('parses a valid structured JSON payload', () => {
    const raw = JSON.stringify({
      changes: [
        {
          field: 'Entrance facade',
          oldValue: 'Limestone',
          newValue: 'Terracotta',
          oldEvidence: 'Entrance facade: limestone.',
          newEvidence: 'Entrance facade: terracotta.',
          affectedDepartments: ['Marketing'],
          suggestedAction: 'Update brochure visuals and elevation renders.',
          confidence: 0.98,
          impactType: 'inferred'
        }
      ],
      unchangedItems: ['Apartment mix: 2 and 3 BHK']
    });

    const parsed = parseAndValidateAIJson(raw);
    expect(parsed.changes).toHaveLength(1);
    expect(parsed.changes[0].field).toBe('Entrance facade');
    expect(parsed.unchangedItems).toEqual(['Apartment mix: 2 and 3 BHK']);
  });

  it('strips accidental markdown code fences around valid JSON', () => {
    const raw = '```json\n{"changes":[],"unchangedItems":["Apartment mix: 2 and 3 BHK"]}\n```';
    const parsed = parseAndValidateAIJson(raw);
    expect(parsed.changes).toEqual([]);
    expect(parsed.unchangedItems).toHaveLength(1);
  });

  it('rejects malformed JSON with AI_MALFORMED_RESPONSE', () => {
    expect(() => parseAndValidateAIJson('{ not valid json')).toThrowError(
      /invalid JSON/i
    );
  });

  it('rejects schema-invalid payload (missing required fields / bad department)', () => {
    const bad = JSON.stringify({
      changes: [
        {
          field: 'Facade',
          oldValue: 'Stone',
          newValue: 'Brick',
          affectedDepartments: ['Legal'],
          confidence: 1.8
        }
      ]
    });
    expect(() => parseAndValidateAIJson(bad)).toThrowError(/schema/i);
  });
});

describe('Evidence grounding & deterministic fingerprinting', () => {
  const v1 = 'Project: Cedar Heights (fictional).\n\nEntrance facade: limestone.\n\nApartment mix: 2 and 3 BHK.';
  const v2 = 'Project: Cedar Heights (fictional).\n\nEntrance facade: terracotta.\n\nApartment mix: 2 and 3 BHK.';

  it('verifies verbatim quotes case- and whitespace-insensitively', () => {
    expect(verifyEvidenceInSource('entrance facade:  limestone', v1)).toBe(true);
    expect(verifyEvidenceInSource('Entrance facade: marble', v1)).toBe(false);
  });

  it('flags fabricated evidence quotes for manual review', () => {
    const result = evaluateEvidenceGrounding({
      oldEvidence: 'Entrance facade: marble',
      newEvidence: 'Entrance facade: terracotta',
      fromText: v1,
      toText: v2,
      confidence: 0.95
    });
    expect(result.oldVerified).toBe(false);
    expect(result.newVerified).toBe(true);
    expect(result.evidenceVerified).toBe(false);
    expect(result.flaggedForManualReview).toBe(true);
    expect(result.flagReason).toMatch(/Previous-version evidence/i);
  });

  it('flags low confidence changes even when quotes match', () => {
    const result = evaluateEvidenceGrounding({
      oldEvidence: 'Entrance facade: limestone',
      newEvidence: 'Entrance facade: terracotta',
      fromText: v1,
      toText: v2,
      confidence: 0.55
    });
    expect(result.evidenceVerified).toBe(true);
    expect(result.flaggedForManualReview).toBe(true);
    expect(result.flagReason).toMatch(/below the 70%/i);
  });

  it('produces identical fingerprints for normalized duplicates', () => {
    const fp1 = computeChangeFingerprint({
      field: 'Entrance facade',
      oldValue: 'Limestone',
      newValue: 'Terracotta'
    });
    const fp2 = computeChangeFingerprint({
      field: '  entrance   facade ',
      oldValue: 'limestone.',
      newValue: 'TERRACOTTA'
    });
    expect(fp1).toBe(fp2);
  });
});

describe('GrokProvider API handling', () => {
  it('returns honest 503 when GROK_API_KEY is not configured', async () => {
    const provider = new GrokProvider({ apiKey: '' });
    await expect(
      provider.compareDocuments({
        projectName: 'Cedar Heights',
        documentTitle: 'Brief',
        fromVersionNumber: 1,
        fromText: 'A',
        toVersionNumber: 2,
        toText: 'B'
      })
    ).rejects.toMatchObject({ statusCode: 503, code: 'AI_PROVIDER_NOT_CONFIGURED' });
  });

  it('handles xAI Responses API structured output and strips PII from prompt', async () => {
    let capturedBody = '';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        capturedBody = String(init?.body || '');
        return new Response(
          JSON.stringify({
            output_text: JSON.stringify({
              changes: [
                {
                  field: 'Entrance facade',
                  oldValue: 'Limestone',
                  newValue: 'Terracotta',
                  oldEvidence: 'Entrance facade: limestone',
                  newEvidence: 'Entrance facade: terracotta',
                  affectedDepartments: ['Marketing'],
                  suggestedAction: 'Update brochures.',
                  confidence: 0.99,
                  impactType: 'inferred'
                }
              ],
              unchangedItems: ['Apartment mix: 2 and 3 BHK']
            }),
            usage: { input_tokens: 180, output_tokens: 95 }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      })
    );

    const provider = new GrokProvider({
      apiKey: 'test-key-not-real',
      apiUrl: 'https://api.x.ai/v1/responses',
      model: 'grok-4.3'
    });
    const res = await provider.compareDocuments({
      projectName: 'Cedar Heights',
      documentTitle: 'Project Brief',
      fromVersionNumber: 1,
      fromText: 'Entrance facade: limestone.',
      toVersionNumber: 2,
      toText: 'Entrance facade: terracotta.'
    });

    expect(res.payload.changes).toHaveLength(1);
    expect(res.promptTokens).toBe(180);
    expect(res.completionTokens).toBe(95);
    expect(capturedBody).toContain('"json_schema"');
    expect(capturedBody).not.toContain('@alpha.demo');
  });

  it('handles HTTP 429 rate limiting gracefully', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('rate limited', { status: 429 }))
    );

    const provider = new GrokProvider({
      apiKey: 'test-key-not-real',
      apiUrl: 'https://api.x.ai/v1/responses'
    });
    await expect(
      provider.compareDocuments({
        projectName: 'Cedar Heights',
        documentTitle: 'Brief',
        fromVersionNumber: 1,
        fromText: 'a',
        toVersionNumber: 2,
        toText: 'b'
      })
    ).rejects.toMatchObject({ statusCode: 429, code: 'AI_RATE_LIMITED' });
  });
});

describe('File security validation', () => {
  it('accepts valid UTF-8 TXT document', async () => {
    const buf = Buffer.from('Entrance facade: limestone.', 'utf8');
    const result = await validateAndExtractBuffer(buf, '.txt');
    expect(result.detectedMimeType).toBe('text/plain');
    expect(result.extractedText).toContain('limestone');
    expect(result.sha256Hash).toHaveLength(64);
  });

  it('rejects empty files and binary disguised as .txt', async () => {
    await expect(validateAndExtractBuffer(Buffer.alloc(0), '.txt')).rejects.toMatchObject({
      statusCode: 400
    });
    await expect(
      validateAndExtractBuffer(Buffer.from([0x41, 0x00, 0x42]), '.txt')
    ).rejects.toThrowError(/binary/i);
  });

  it('rejects spoofed PDF without %PDF- signature and disallowed extensions', async () => {
    await expect(
      validateAndExtractBuffer(Buffer.from('not really a pdf'), '.pdf')
    ).rejects.toThrowError(/signature/i);
    await expect(
      validateAndExtractBuffer(Buffer.from('echo hi'), '.sh')
    ).rejects.toThrowError(/Only \.txt/i);
  });

  it('blocks path traversal and sanitizes display filenames', () => {
    expect(() => resolveSafeStoragePath('../../etc/passwd')).toThrowError(/Invalid/i);
    expect(() => resolveSafeStoragePath('sub/file.txt')).toThrowError(/Invalid/i);
    expect(sanitizeDisplayFilename('../../evil<script>.txt')).toBe('evil_script_.txt');
  });
});
