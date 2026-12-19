import crypto from 'crypto';

export const VENUE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateVenueHostCode(): string {
  const bytes = crypto.randomBytes(8);
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i++) {
    part1 += VENUE_CODE_ALPHABET[bytes[i] % VENUE_CODE_ALPHABET.length];
    part2 += VENUE_CODE_ALPHABET[bytes[i + 4] % VENUE_CODE_ALPHABET.length];
  }
  return `SDH-${part1}-${part2}`;
}

export function generateQrActivationToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export function normalizePhoneDigits(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw.replace(/\D+/g, '').slice(-15);
}

export function normalizeVenueHostCode(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function normalizeNameForComparison(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function phoneNumbersMatch(storedDigits: string, suppliedDigits: string): boolean {
  if (!storedDigits || !suppliedDigits) return false;
  if (storedDigits === suppliedDigits) return true;
  // Handle optional leading country code '1' for North American 10-digit numbers
  const s10 = storedDigits.length === 11 && storedDigits.startsWith('1') ? storedDigits.slice(1) : storedDigits;
  const p10 = suppliedDigits.length === 11 && suppliedDigits.startsWith('1') ? suppliedDigits.slice(1) : suppliedDigits;
  return s10.length >= 7 && s10 === p10;
}

export function deriveAuthMethod(email?: string, phoneDigits?: string): 'google_or_email' | 'qr_phone' | 'both' {
  const hasEmail = Boolean(email && email.includes('@'));
  const hasPhone = Boolean(phoneDigits && phoneDigits.length >= 7);
  if (hasEmail && hasPhone) return 'both';
  if (hasEmail) return 'google_or_email';
  return 'qr_phone';
}
