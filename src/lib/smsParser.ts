export type MfsGateway = 'bkash' | 'nagad' | 'rocket';

export interface ParsedSmsPayment {
  gateway: MfsGateway;
  trxId: string;
  amount: number;
  senderNumber: string;
  rawSms: string;
  verifId: string;
}

export function buildVerificationId(gateway: MfsGateway, trxId: string): string {
  const cleanTrx = trxId
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 60);
  return `${gateway}_${cleanTrx}`;
}

export function normalizeTrxId(trxId: string): string {
  return trxId
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 60);
}

export function detectGatewayFromSms(text: string, fallback: MfsGateway = 'bkash'): MfsGateway {
  const lower = text.toLowerCase();
  if (lower.includes('nagad') || lower.includes('txnid:') || lower.includes('uddokta')) {
    return 'nagad';
  }
  if (lower.includes('rocket') || lower.includes('dbbl') || lower.includes('a/c:')) {
    return 'rocket';
  }
  if (lower.includes('bkash') || lower.includes('trxid')) {
    return 'bkash';
  }
  return fallback;
}

export function parseMfsSms(rawText: string, fallbackGateway: MfsGateway = 'bkash'): ParsedSmsPayment | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const gateway = detectGatewayFromSms(trimmed, fallbackGateway);

  // Extract TrxID / TxnID
  const trxMatch =
    trimmed.match(/(?:TrxID|TxnID|TxnId|Transaction\s*ID|Ref\s*ID)\s*[:\-]?\s*([A-Za-z0-9_-]{4,40})/i) ||
    trimmed.match(/\b([A-Z0-9]{8,14})\b/);
  const trxId = trxMatch ? normalizeTrxId(trxMatch[1]) : '';
  if (!trxId || trxId.length < 4) return null;

  // Extract Amount (avoid Balance Tk ... by matching received/cash in/payment/amount first)
  const amountMatch =
    trimmed.match(/(?:received|payment|cash\s*in|amount|send\s*money)[^0-9]{0,20}(?:Tk|BDT|৳)?\s*[:\-]?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i) ||
    trimmed.match(/(?:Tk|BDT|৳)\s*[:\-]?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
  const amount = amountMatch ? Number(amountMatch[1].replace(/,/g, '')) : 0;
  if (!Number.isFinite(amount) || amount <= 0 || amount > 500000) return null;

  // Extract Sender BD mobile number (11 digits or 12 digits for Rocket)
  const phoneMatch = trimmed.match(/(?:\+?88)?(01[3-9][0-9]{8,9})/);
  const senderNumber = phoneMatch ? phoneMatch[1] : '';

  return {
    gateway,
    trxId,
    amount: Math.round(amount * 100) / 100,
    senderNumber,
    rawSms: trimmed.slice(0, 400),
    verifId: buildVerificationId(gateway, trxId),
  };
}

export function parseBulkMfsSms(bulkText: string, fallbackGateway: MfsGateway = 'bkash'): ParsedSmsPayment[] {
  // Split by double newline or lines that contain TrxID/TxnID
  const chunks = bulkText
    .split(/\n{2,}|\r?\n(?=(?:You have|Money Received|Cash In|Tk\s|Payment|bKash|Nagad|Rocket))/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const results: ParsedSmsPayment[] = [];
  const seen = new Set<string>();

  for (const chunk of chunks) {
    const parsed = parseMfsSms(chunk, fallbackGateway);
    if (parsed && !seen.has(parsed.verifId)) {
      seen.add(parsed.verifId);
      results.push(parsed);
    }
  }
  return results;
}

export function extractPartialSmsFields(rawText: string): {
  trxId?: string;
  senderNumber?: string;
  amount?: number;
  gateway?: MfsGateway;
} {
  const trimmed = rawText.trim();
  if (!trimmed) return {};
  const trxMatch = trimmed.match(/(?:TrxID|TxnID|TxnId|Transaction\s*ID)\s*[:\-]?\s*([A-Za-z0-9_-]{4,40})/i);
  const phoneMatch = trimmed.match(/(?:\+?88)?(01[3-9][0-9]{8,9})/);
  const amountMatch =
    trimmed.match(/(?:received|payment|cash\s*in|amount|send\s*money)[^0-9]{0,20}(?:Tk|BDT|৳)?\s*[:\-]?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i) ||
    trimmed.match(/(?:Tk|BDT|৳)\s*[:\-]?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);

  return {
    trxId: trxMatch ? normalizeTrxId(trxMatch[1]) : undefined,
    senderNumber: phoneMatch ? phoneMatch[1] : undefined,
    amount: amountMatch ? Number(amountMatch[1].replace(/,/g, '')) : undefined,
    gateway: detectGatewayFromSms(trimmed),
  };
}
