import crypto from 'crypto';

export type StoredHostScheduleShowType = 'karaoke' | 'dj' | 'trivia' | 'mixed' | 'livestream';
export type StoredHostScheduleStatus = 'scheduled' | 'confirmed' | 'completed' | 'cancelled';

export interface StoredHostScheduleShift {
  id: string;
  hostRosterId?: string;
  hostUserId?: string;
  hostName: string;
  hostEmail?: string;
  hostPhone?: string;
  venueId?: string;
  venueName: string;
  date: string;
  startTime: string;
  endTime: string;
  showType: StoredHostScheduleShowType;
  status: StoredHostScheduleStatus;
  notes?: string;
  hostNote?: string;
  confirmedAt?: number;
  confirmedBy?: string;
  replacementRequested?: boolean;
  replacementReason?: string;
  proposedReplacementHostName?: string;
  replacementRequestedAt?: number;
  replacedFromHostName?: string;
  replacedAt?: number;
  seriesId?: string;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export const VALID_SCHEDULE_SHOW_TYPES = new Set<StoredHostScheduleShowType>([
  'karaoke',
  'dj',
  'trivia',
  'mixed',
  'livestream',
]);

export const VALID_SCHEDULE_STATUSES = new Set<StoredHostScheduleStatus>([
  'scheduled',
  'confirmed',
  'completed',
  'cancelled',
]);

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidTimeHHMM(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) return false;
  const [h, m] = value.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = String(dt.getUTCFullYear()).padStart(4, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function sanitizeStoredScheduleShift(raw: unknown): StoredHostScheduleShift | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const date = typeof item.date === 'string' ? item.date.trim() : '';
  const startTime = typeof item.startTime === 'string' ? item.startTime.trim() : '';
  const endTime = typeof item.endTime === 'string' ? item.endTime.trim() : '';
  const hostName = typeof item.hostName === 'string' ? item.hostName.trim().slice(0, 80) : '';
  const venueName = typeof item.venueName === 'string' ? item.venueName.trim().slice(0, 100) : '';
  if (!isValidIsoDate(date) || !isValidTimeHHMM(startTime) || !isValidTimeHHMM(endTime) || !hostName || !venueName) {
    return null;
  }
  const showType: StoredHostScheduleShowType =
    typeof item.showType === 'string' && VALID_SCHEDULE_SHOW_TYPES.has(item.showType as StoredHostScheduleShowType)
      ? (item.showType as StoredHostScheduleShowType)
      : 'mixed';
  const status: StoredHostScheduleStatus =
    typeof item.status === 'string' && VALID_SCHEDULE_STATUSES.has(item.status as StoredHostScheduleStatus)
      ? (item.status as StoredHostScheduleStatus)
      : 'scheduled';

  return {
    id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 48) : `shift_${crypto.randomUUID().slice(0, 8)}`,
    hostRosterId: typeof item.hostRosterId === 'string' && item.hostRosterId.trim() ? item.hostRosterId.trim().slice(0, 48) : undefined,
    hostUserId: typeof item.hostUserId === 'string' && item.hostUserId.trim() ? item.hostUserId.trim().slice(0, 64) : undefined,
    hostName,
    hostEmail: typeof item.hostEmail === 'string' && item.hostEmail.trim() ? item.hostEmail.toLowerCase().trim().slice(0, 150) : undefined,
    hostPhone: typeof item.hostPhone === 'string' && item.hostPhone.trim() ? item.hostPhone.trim().slice(0, 32) : undefined,
    venueId: typeof item.venueId === 'string' && item.venueId.trim() ? item.venueId.trim().slice(0, 64) : undefined,
    venueName,
    date,
    startTime,
    endTime,
    showType,
    status,
    notes: typeof item.notes === 'string' ? item.notes.trim().slice(0, 300) : undefined,
    hostNote: typeof item.hostNote === 'string' ? item.hostNote.trim().slice(0, 240) : undefined,
    confirmedAt: typeof item.confirmedAt === 'number' ? item.confirmedAt : undefined,
    confirmedBy: typeof item.confirmedBy === 'string' ? item.confirmedBy.trim().slice(0, 80) : undefined,
    replacementRequested: item.replacementRequested === true ? true : undefined,
    replacementReason: typeof item.replacementReason === 'string' && item.replacementReason.trim() ? item.replacementReason.trim().slice(0, 240) : undefined,
    proposedReplacementHostName: typeof item.proposedReplacementHostName === 'string' && item.proposedReplacementHostName.trim() ? item.proposedReplacementHostName.trim().slice(0, 80) : undefined,
    replacementRequestedAt: typeof item.replacementRequestedAt === 'number' ? item.replacementRequestedAt : undefined,
    replacedFromHostName: typeof item.replacedFromHostName === 'string' && item.replacedFromHostName.trim() ? item.replacedFromHostName.trim().slice(0, 80) : undefined,
    replacedAt: typeof item.replacedAt === 'number' ? item.replacedAt : undefined,
    seriesId: typeof item.seriesId === 'string' && item.seriesId.trim() ? item.seriesId.trim().slice(0, 48) : undefined,
    createdBy: typeof item.createdBy === 'string' && item.createdBy.trim() ? item.createdBy.trim().slice(0, 80) : 'Admin',
    createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
    updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
  };
}

export function sortHostSchedules(list: StoredHostScheduleShift[]): StoredHostScheduleShift[] {
  return [...list].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    const timeCmp = a.startTime.localeCompare(b.startTime);
    if (timeCmp !== 0) return timeCmp;
    return a.createdAt - b.createdAt;
  });
}

export function shiftsBelongToSameHost(
  a: Pick<StoredHostScheduleShift, 'hostRosterId' | 'hostEmail' | 'hostName'>,
  b: Pick<StoredHostScheduleShift, 'hostRosterId' | 'hostEmail' | 'hostName'>
): boolean {
  if (a.hostRosterId && b.hostRosterId && a.hostRosterId === b.hostRosterId) return true;
  if (a.hostEmail && b.hostEmail && a.hostEmail.toLowerCase() === b.hostEmail.toLowerCase()) return true;
  return a.hostName.toLowerCase().trim() === b.hostName.toLowerCase().trim();
}

export function shiftsOverlapInTime(
  a: Pick<StoredHostScheduleShift, 'date' | 'startTime' | 'endTime'>,
  b: Pick<StoredHostScheduleShift, 'date' | 'startTime' | 'endTime'>
): boolean {
  if (a.date !== b.date) return false;
  const aStart = timeToMinutes(a.startTime);
  const aEndRaw = timeToMinutes(a.endTime);
  const aEnd = aEndRaw <= aStart ? aEndRaw + 1440 : aEndRaw;
  const bStart = timeToMinutes(b.startTime);
  const bEndRaw = timeToMinutes(b.endTime);
  const bEnd = bEndRaw <= bStart ? bEndRaw + 1440 : bEndRaw;
  return aStart < bEnd && bStart < aEnd;
}
