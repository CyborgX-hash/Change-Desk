import crypto from 'crypto';

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, ' ')
    .replace(/[.,;:]+$/g, '')
    .trim();
}

export function verifyEvidenceInSource(quote: string, sourceText: string): boolean {
  const cleanQuote = normalizeForMatch(quote);
  if (!cleanQuote || cleanQuote.length < 2) {
    return false;
  }
  const cleanSource = normalizeForMatch(sourceText);
  return cleanSource.includes(cleanQuote);
}

export function computeChangeFingerprint(params: {
  field: string;
  oldValue: string;
  newValue: string;
}): string {
  const raw = [
    normalizeForMatch(params.field),
    normalizeForMatch(params.oldValue),
    normalizeForMatch(params.newValue)
  ].join('|');
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function evaluateEvidenceGrounding(params: {
  oldEvidence: string;
  newEvidence: string;
  fromText: string;
  toText: string;
  confidence: number;
}): {
  oldVerified: boolean;
  newVerified: boolean;
  evidenceVerified: boolean;
  flaggedForManualReview: boolean;
  flagReason: string | null;
} {
  const oldVerified = verifyEvidenceInSource(params.oldEvidence, params.fromText);
  const newVerified = verifyEvidenceInSource(params.newEvidence, params.toText);
  const evidenceVerified = oldVerified && newVerified;

  const reasons: string[] = [];
  if (!oldVerified) {
    reasons.push('Previous-version evidence quote could not be matched verbatim in the source document.');
  }
  if (!newVerified) {
    reasons.push('New-version evidence quote could not be matched verbatim in the source document.');
  }
  if (params.confidence < 0.7) {
    reasons.push(`AI confidence score (${Math.round(params.confidence * 100)}%) is below the 70% threshold.`);
  }

  return {
    oldVerified,
    newVerified,
    evidenceVerified,
    flaggedForManualReview: reasons.length > 0,
    flagReason: reasons.length > 0 ? reasons.join(' ') : null
  };
}
