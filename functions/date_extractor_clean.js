// Simple document intelligence engine to extract Start and Expiry dates
// Usage: require and call extractDatesFromText(text)
// Or run with `node date_extractor.js "raw text..."` to print JSON

'use strict';

const MONTHS = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12
};

const START_KEYWORDS = [
  'issued on', 'date of issue', 'date issued', 'issued', 'valid from', 'start date', 'effective', 'issue date'
];

const EXPIRY_KEYWORDS = [
  'expiry date', 'expires on', 'expires', 'valid until', 'valid thru', 'valid thru.', 'valid till', 'expiry', 'valid until', 'valid thru', 'valid thru.'
];

const IGNORE_CONTEXT = [
  'date of birth', 'dob', 'born', 'birth', 'transaction', 'invoice', 'invoice date', 'paid on', 'payment', 'passport no', 'passport', 'phone', 'tel:'
];

function normalizeSpaces(s) {
  return s.replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
}

function pad(n) { return n < 10 ? '0' + n : '' + n; }

function toISO(y, m, d) {
  if (!y || !m || !d) return null;
  y = Number(y);
  m = Number(m);
  d = Number(d);
  if (y < 100) y += y >= 70 ? 1900 : 2000;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (isNaN(date.getTime())) return null;
  // produce YYYY-MM-DD
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function parseMonthNameDate(str) {
  // Examples: "15 January 2023", "Jan 15, 2023", "January 2023"
  const rx = /(?:(\d{1,2})(?:st|nd|rd|th)?\s*(?:of\s*)?)?\s*([A-Za-z]{3,9})\.?\s*,?\s*(\d{4})/i;
  const m = rx.exec(str);
  if (m) {
    const day = m[1] ? Number(m[1]) : 1;
    const mon = MONTHS[m[2].toLowerCase().slice(0,3)];
    const year = Number(m[3]);
    if (mon && year) return toISO(year, mon, day);
  }
  // Month Year like "January 2023"
  const rx2 = /([A-Za-z]{3,9})\s+(\d{4})/i;
  const m2 = rx2.exec(str);
  if (m2) {
    const mon = MONTHS[m2[1].toLowerCase().slice(0,3)];
    const year = Number(m2[2]);
    if (mon && year) return toISO(year, mon, 1);
  }
  return null;
}

function parseISOish(str) {
  // YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD
  const rx = /(20\d{2}|19\d{2})[\-\/. ](0?[1-9]|1[0-2])[\-\/. ](0?[1-9]|[12][0-9]|3[01])/;
  const m = rx.exec(str);
  if (m) return toISO(m[1], m[2], m[3]);
  return null;
}

function parseDMYorMDY(str) {
  // Try DMY first: DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const rx = /(0?[1-9]|[12][0-9]|3[01])[\/\-\. ](0?[1-9]|1[0-2])[\/\-\. ](\d{2,4})/;
  const m = rx.exec(str);
  if (m) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    let y = Number(m[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    // Basic sanity
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return toISO(y, mo, d);
  }
  // Try MDY (US) fallback if above didn't match
  const rx2 = /(0?[1-9]|1[0-2])[\/\-\. ](0?[1-9]|[12][0-9]|3[01])[\/\-\. ](\d{2,4})/;
  const m2 = rx2.exec(str);
  if (m2) {
    const mo = Number(m2[1]);
    const d = Number(m2[2]);
    let y = Number(m2[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return toISO(y, mo, d);
  }
  return null;
}

function parseYearOnly(str) {
  const rx = /(19\d{2}|20\d{2})/;
  const m = rx.exec(str);
  if (m) return toISO(Number(m[1]), 1, 1);
  return null;
}

function parseDateString(s) {
  if (!s || typeof s !== 'string') return null;
  const cleaned = s.replace(/[,\(\)]/g, ' ');
  let iso = parseISOish(cleaned);
  if (iso) return iso;
  iso = parseMonthNameDate(cleaned);
  if (iso) return iso;
  iso = parseDMYorMDY(cleaned);
  if (iso) return iso;
  iso = parseYearOnly(cleaned);
  return iso;
}

function findAllDateMatches(text) {
  const candidates = [];
  const normalized = text;
  // Date regex general to find likely tokens
  const tokenRx = /((?:\d{1,4}[\/-\.\s]\d{1,4}[\/-\.\s]\d{2,4})|(?:\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s*,?\s*\d{4})|(?:[A-Za-z]{3,9}\s+\d{4})|(?:\d{4}[\/-]\d{1,2}[\/-]\d{1,2})|(?:\d{4})))/gi;
  let m;
  while ((m = tokenRx.exec(normalized)) !== null) {
    const raw = m[1];
    const idx = m.index;
    const windowStart = Math.max(0, idx - 60);
    const windowEnd = Math.min(normalized.length, idx + raw.length + 60);
    const context = normalized.slice(windowStart, windowEnd);
    const iso = parseDateString(raw);
    if (!iso) continue;
    candidates.push({ raw, index: idx, context, iso });
  }
  return candidates;
}

function containsAny(haystack, arr) {
  if (!haystack) return false;
  const s = haystack.toLowerCase();
  return arr.some(k => s.includes(k));
}

function nearestKeywordDistance(context, keywords) {
  if (!context) return Infinity;
  const lower = context.toLowerCase();
  let best = Infinity;
  for (const k of keywords) {
    const idx = lower.indexOf(k);
    if (idx >= 0) {
      best = Math.min(best, idx);
    }
  }
  return best;
}

function extractDatesFromText(rawText) {
  const text = normalizeSpaces(String(rawText || ''));
  const result = {
    startDate: null,
    expiryDate: null,
    confidenceLevel: 'low',
    processingStatus: 'manual_review_required',
    _candidates: []
  };

  if (!text) return result;

  // Try range detection first (e.g., "valid from X to Y", "from X - Y")
  const rangeRx = /(?:valid\s+from|from|effective\s+from)?\s*([\s\S]{0,60}?)(\d{1,4}[\/-\.\s][\dA-Za-z\/-\.\s]{1,60}?\d{2,4})\s*(?:to|\-|until|through|thru)\s*([\s\S]{0,60}?)(\d{1,4}[\/-\.\s][\dA-Za-z\/-\.\s]{1,60}?\d{2,4})/i;
  const rmatch = rangeRx.exec(text);
  if (rmatch) {
    const rawA = rmatch[2];
    const rawB = rmatch[4];
    const aIso = parseDateString(rawA);
    const bIso = parseDateString(rawB);
    if (aIso && bIso) {
      result.startDate = aIso;
      result.expiryDate = bIso;
      result.confidenceLevel = 'high';
      result.processingStatus = 'success';
      result._candidates.push({ role: 'start', raw: rawA, iso: aIso, reason: 'range' });
      result._candidates.push({ role: 'expiry', raw: rawB, iso: bIso, reason: 'range' });
      return result;
    }
  }

  // Find all date-like tokens
  let candidates = findAllDateMatches(text).map(c => ({ ...c, label: null, score: 0 }));

  // Filter out candidates in ignore contexts
  candidates = candidates.filter(c => !containsAny(c.context, IGNORE_CONTEXT));

  // Attach label info by scanning context before the match
  for (const c of candidates) {
    const before = (c.context || '').toLowerCase();
    // proximity: closer label before match increases score
    let startDist = nearestKeywordDistance(before, START_KEYWORDS);
    let expiryDist = nearestKeywordDistance(before, EXPIRY_KEYWORDS);
    if (startDist !== Infinity) {
      c.label = 'start';
      c.score = Math.max(c.score, 1 / (1 + startDist));
    }
    if (expiryDist !== Infinity) {
      // If both, choose the closer one
      if (!c.label || expiryDist < startDist) c.label = 'expiry';
      c.score = Math.max(c.score, 1 / (1 + expiryDist));
    }
    // basic parser confidence boost
    if (c.iso) c.score = Math.max(c.score, 0.2);
  }

  // If we have labelled start and expiry candidates, pick the best of each
  const startCandidates = candidates.filter(c => c.label === 'start');
  const expiryCandidates = candidates.filter(c => c.label === 'expiry');

  if (startCandidates.length && expiryCandidates.length) {
    const pickStart = startCandidates.sort((a,b) => b.score - a.score)[0];
    const pickExpiry = expiryCandidates.sort((a,b) => b.score - a.score)[0];
    result.startDate = pickStart.iso || null;
    result.expiryDate = pickExpiry.iso || null;
    result._candidates.push(pickStart, pickExpiry);
    if (result.startDate && result.expiryDate) {
      result.confidenceLevel = 'high';
      result.processingStatus = 'success';
      return result;
    }
  }

  // If at least two date candidates exist, and none labelled, use earliest/latest
  const parsedCandidates = candidates.filter(c => c.iso).map(c => ({ ...c, dateObj: new Date(c.iso) }));
  if (parsedCandidates.length >= 2) {
    parsedCandidates.sort((a,b) => a.dateObj - b.dateObj);
    result.startDate = parsedCandidates[0].iso;
    result.expiryDate = parsedCandidates[parsedCandidates.length - 1].iso;
    result._candidates = parsedCandidates;
    result.confidenceLevel = 'medium';
    result.processingStatus = 'success';
    return result;
  }

  // If exactly one date found, try to classify by nearby keywords or otherwise return single
  if (parsedCandidates.length === 1) {
    const only = parsedCandidates[0];
    const ctx = (only.context || '').toLowerCase();
    if (containsAny(ctx, START_KEYWORDS)) {
      result.startDate = only.iso;
      result.expiryDate = null;
    } else if (containsAny(ctx, EXPIRY_KEYWORDS)) {
      result.startDate = null;
      result.expiryDate = only.iso;
    } else {
      // unknown role   treat as start by default
      result.startDate = only.iso;
      result.expiryDate = null;
    }
    result._candidates.push(only);
    result.confidenceLevel = 'low';
    result.processingStatus = 'manual_review_required';
    return result;
  }

  // No dates found
  return result;
}

module.exports = { extractDatesFromText };

// CLI support: node date_extractor.js "your text"
if (require.main === module) {
  const arg = process.argv.slice(2).join(' ');
  const input = arg || '';
  const out = extractDatesFromText(input);
  // Must output strict JSON only
  console.log(JSON.stringify({
    startDate: out.startDate,
    expiryDate: out.expiryDate,
    confidenceLevel: out.confidenceLevel,
    processingStatus: out.processingStatus
  }));
}
