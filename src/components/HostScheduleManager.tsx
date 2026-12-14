import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  HostRosterMember,
  HostScheduleShift,
  HostScheduleShowType,
  HostScheduleStatus,
  User,
  Venue,
} from '../types';
import {
  AlertTriangle,
  ArrowLeftRight,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Edit3,
  LayoutGrid,
  List,
  MapPin,
  MessageSquare,
  Plus,
  RefreshCw,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';

export const SHOW_TYPE_LABELS: Record<HostScheduleShowType, string> = {
  karaoke: 'Karaoke',
  dj: 'DJ Set',
  trivia: 'Trivia / Games',
  mixed: 'Mixed Show',
  livestream: 'Live Stream',
};

export const STATUS_LABELS: Record<HostScheduleStatus, string> = {
  scheduled: 'Scheduled',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = String(dt.getUTCFullYear()).padStart(4, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function getMondayOfWeek(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  return addDaysIso(isoDate, diff);
}

export function formatTime12h(hhmm: string): string {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return hhmm;
  const [hRaw, m] = hhmm.split(':').map(Number);
  const period = hRaw >= 12 ? 'PM' : 'AM';
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function computeShiftHours(startTime: string, endTime: string): number {
  if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) return 0;
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  const startMin = sh * 60 + sm;
  let endMin = eh * 60 + em;
  if (endMin <= startMin) endMin += 1440;
  return Math.round(((endMin - startMin) / 60) * 10) / 10;
}

export function formatShiftDateShort(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatRelativeDayLabel(isoDate: string): string {
  const today = getTodayIsoDate();
  if (isoDate === today) return 'Today';
  if (isoDate === addDaysIso(today, 1)) return 'Tomorrow';
  if (isoDate === addDaysIso(today, -1)) return 'Yesterday';
  const [ty, tm, td] = today.split('-').map(Number);
  const [sy, sm, sd] = isoDate.split('-').map(Number);
  const diffDays = Math.round(
    (Date.UTC(sy, sm - 1, sd) - Date.UTC(ty, tm - 1, td)) / 86400000
  );
  if (diffDays > 1 && diffDays <= 14) return `In ${diffDays} days`;
  if (diffDays < -1 && diffDays >= -14) return `${Math.abs(diffDays)} days ago`;
  return formatShiftDateShort(isoDate);
}

function escapeIcsText(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function formatIcsDateTimeLocal(isoDate: string, hhmm: string): string {
  const datePart = isoDate.replace(/-/g, '');
  const timePart = `${hhmm.replace(':', '')}00`;
  return `${datePart}T${timePart}`;
}

export function downloadShiftsIcs(shifts: HostScheduleShift[], fileName: string): void {
  if (shifts.length === 0) return;
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ShowDrive//Host Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const s of shifts) {
    const [sh, sm] = s.startTime.split(':').map(Number);
    const [eh, em] = s.endTime.split(':').map(Number);
    const endsNextDay = eh * 60 + em <= sh * 60 + sm;
    const endIsoDate = endsNextDay ? addDaysIso(s.date, 1) : s.date;
    const descParts = [
      `Host: ${s.hostName}`,
      `Format: ${SHOW_TYPE_LABELS[s.showType] || s.showType}`,
      `Status: ${STATUS_LABELS[s.status] || s.status}`,
      s.notes ? `Booth Notes: ${s.notes}` : '',
      s.hostNote ? `Host Note: ${s.hostNote}` : '',
    ].filter(Boolean);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${s.id}@showdrive.ca`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${formatIcsDateTimeLocal(s.date, s.startTime)}`);
    lines.push(`DTEND:${formatIcsDateTimeLocal(endIsoDate, s.endTime)}`);
    lines.push(`SUMMARY:${escapeIcsText(`ShowDrive ${SHOW_TYPE_LABELS[s.showType]} — ${s.venueName}`)}`);
    lines.push(`LOCATION:${escapeIcsText(s.venueName)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

interface HostScheduleManagerProps {
  currentUser: User | null;
  canManageSchedule: boolean;
  initialMode?: 'admin' | 'host';
  rosterMembers: HostRosterMember[];
  venues: Venue[];
  onNotice: (tone: 'success' | 'error', text: string) => void;
  onOpenAuthModal: () => void;
  onOpenRosterTab?: () => void;
  onSchedulesSynced?: (summary: { myShifts: HostScheduleShift[]; allShifts: HostScheduleShift[] }) => void;
}

const CUSTOM_HOST_VALUE = '__custom__';
const SELF_ADMIN_VALUE = '__self__';
const CUSTOM_VENUE_VALUE = '__custom_venue__';

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export const HostScheduleManager: React.FC<HostScheduleManagerProps> = ({
  currentUser,
  canManageSchedule,
  initialMode,
  rosterMembers,
  venues,
  onNotice,
  onOpenAuthModal,
  onOpenRosterTab,
  onSchedulesSynced,
}) => {
  const resolvedDefaultMode: 'admin' | 'host' = canManageSchedule
    ? initialMode || 'admin'
    : 'host';

  const [sectionMode, setSectionMode] = useState<'admin' | 'host'>(resolvedDefaultMode);
  const [adminShifts, setAdminShifts] = useState<HostScheduleShift[]>([]);
  const [myShifts, setMyShifts] = useState<HostScheduleShift[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyShiftId, setBusyShiftId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Admin view state
  const [adminLayout, setAdminLayout] = useState<'list' | 'week'>('list');
  const [weekStartIso, setWeekStartIso] = useState<string>(() => getMondayOfWeek(getTodayIsoDate()));
  const [filterHost, setFilterHost] = useState<string>('all');
  const [filterVenue, setFilterVenue] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'upcoming' | 'replacement' | 'all' | HostScheduleStatus>('upcoming');

  // Create / Edit shift composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);
  const [selectedHostKey, setSelectedHostKey] = useState<string>(SELF_ADMIN_VALUE);
  const [hostNameInput, setHostNameInput] = useState('');
  const [hostEmailInput, setHostEmailInput] = useState('');
  const [selectedVenueKey, setSelectedVenueKey] = useState<string>('');
  const [customVenueName, setCustomVenueName] = useState('');
  const [shiftDate, setShiftDate] = useState<string>(() => getTodayIsoDate());
  const [startTime, setStartTime] = useState('20:00');
  const [endTime, setEndTime] = useState('00:00');
  const [showType, setShowType] = useState<HostScheduleShowType>('karaoke');
  const [repeatWeeks, setRepeatWeeks] = useState<number>(1);
  const [shiftNotes, setShiftNotes] = useState('');
  const [savingShift, setSavingShift] = useState(false);

  // Inline Replace Host editor state (works for both Admin direct replacement & Host replacement request)
  const [replacingShiftId, setReplacingShiftId] = useState<string | null>(null);
  const [replaceHostKey, setReplaceHostKey] = useState<string>(CUSTOM_HOST_VALUE);
  const [replaceHostName, setReplaceHostName] = useState('');
  const [replaceHostEmail, setReplaceHostEmail] = useState('');
  const [replaceReason, setReplaceReason] = useState('');
  const [replaceResetConfirm, setReplaceResetConfirm] = useState(true);

  // Host personal view state
  const [hostTimelineFilter, setHostTimelineFilter] = useState<'upcoming' | 'past'>('upcoming');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [expandedNoteShiftId, setExpandedNoteShiftId] = useState<string | null>(null);
  const [copiedWeek, setCopiedWeek] = useState(false);

  useEffect(() => {
    setSectionMode(canManageSchedule ? initialMode || 'admin' : 'host');
  }, [canManageSchedule, initialMode]);

  const fetchSchedules = useCallback(async () => {
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token || token === 'demo_guest_token') {
      setAdminShifts([]);
      setMyShifts([]);
      return;
    }
    setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [myRes, adminRes] = await Promise.all([
        fetch('/api/host/my-schedule', { headers }),
        canManageSchedule ? fetch('/api/admin/host-schedules', { headers }) : Promise.resolve(null),
      ]);

      let nextMy: HostScheduleShift[] = [];
      let nextAll: HostScheduleShift[] = [];

      if (myRes.ok) {
        const myData = await myRes.json();
        nextMy = Array.isArray(myData.shifts) ? myData.shifts : [];
        setMyShifts(nextMy);
      }
      if (adminRes && adminRes.ok) {
        const adminData = await adminRes.json();
        nextAll = Array.isArray(adminData.shifts) ? adminData.shifts : [];
        setAdminShifts(nextAll);
      } else {
        nextAll = nextMy;
        setAdminShifts(nextMy);
      }

      onSchedulesSynced?.({ myShifts: nextMy, allShifts: nextAll });
    } catch {
      onNotice('error', 'Could not load host schedules from server.');
    } finally {
      setLoading(false);
    }
  }, [canManageSchedule, onNotice, onSchedulesSynced]);

  useEffect(() => {
    fetchSchedules();
  }, [fetchSchedules]);

  const activeRoster = useMemo(
    () => rosterMembers.filter((m) => m.active),
    [rosterMembers]
  );

  const handleSelectComposerHostPreset = (key: string) => {
    setSelectedHostKey(key);
    if (key === SELF_ADMIN_VALUE && currentUser) {
      setHostNameInput(currentUser.username || currentUser.email);
      setHostEmailInput(currentUser.email || '');
    } else if (key === CUSTOM_HOST_VALUE) {
      setHostNameInput('');
      setHostEmailInput('');
    } else {
      const member = rosterMembers.find((r) => r.id === key);
      if (member) {
        setHostNameInput(member.name);
        setHostEmailInput(member.email || '');
      }
    }
  };

  const resetComposer = useCallback(
    (prefillDate?: string) => {
      setEditingShiftId(null);
      if (activeRoster.length > 0) {
        setSelectedHostKey(activeRoster[0].id);
        setHostNameInput(activeRoster[0].name);
        setHostEmailInput(activeRoster[0].email || '');
      } else if (currentUser) {
        setSelectedHostKey(SELF_ADMIN_VALUE);
        setHostNameInput(currentUser.username || currentUser.email);
        setHostEmailInput(currentUser.email || '');
      } else {
        setSelectedHostKey(CUSTOM_HOST_VALUE);
        setHostNameInput('');
        setHostEmailInput('');
      }

      if (venues.length > 0) {
        setSelectedVenueKey(venues[0].id);
        setCustomVenueName('');
      } else {
        setSelectedVenueKey(CUSTOM_VENUE_VALUE);
        setCustomVenueName('');
      }
      setShiftDate(prefillDate || getTodayIsoDate());
      setStartTime('20:00');
      setEndTime('00:00');
      setShowType('karaoke');
      setRepeatWeeks(1);
      setShiftNotes('');
    },
    [activeRoster, currentUser, venues]
  );

  const openNewShiftComposer = (prefillDate?: string) => {
    resetComposer(prefillDate);
    setReplacingShiftId(null);
    setComposerOpen(true);
  };

  const openEditShiftComposer = (shift: HostScheduleShift) => {
    setEditingShiftId(shift.id);
    setReplacingShiftId(null);
    if (shift.hostRosterId && rosterMembers.some((m) => m.id === shift.hostRosterId)) {
      setSelectedHostKey(shift.hostRosterId);
    } else if (
      currentUser &&
      ((shift.hostUserId && shift.hostUserId === currentUser.id) ||
        (shift.hostEmail && currentUser.email && shift.hostEmail.toLowerCase() === currentUser.email.toLowerCase()))
    ) {
      setSelectedHostKey(SELF_ADMIN_VALUE);
    } else {
      setSelectedHostKey(CUSTOM_HOST_VALUE);
    }
    setHostNameInput(shift.hostName);
    setHostEmailInput(shift.hostEmail || '');

    const venueMatch = venues.find(
      (v) => (shift.venueId && v.id === shift.venueId) || v.name.toLowerCase() === shift.venueName.toLowerCase()
    );
    if (venueMatch) {
      setSelectedVenueKey(venueMatch.id);
      setCustomVenueName('');
    } else {
      setSelectedVenueKey(CUSTOM_VENUE_VALUE);
      setCustomVenueName(shift.venueName);
    }

    setShiftDate(shift.date);
    setStartTime(shift.startTime);
    setEndTime(shift.endTime);
    setShowType(shift.showType);
    setRepeatWeeks(1);
    setShiftNotes(shift.notes || '');
    setComposerOpen(true);
  };

  // Open the inline Replace Host editor for a shift
  const openReplaceHostPanel = (shift: HostScheduleShift) => {
    if (replacingShiftId === shift.id) {
      setReplacingShiftId(null);
      return;
    }
    setComposerOpen(false);
    setExpandedNoteShiftId(null);
    setReplacingShiftId(shift.id);
    setReplaceResetConfirm(true);
    setReplaceReason(shift.replacementReason || '');

    if (canManageSchedule) {
      // If a host already suggested a replacement host name, prefill it and match roster if possible
      const proposed = shift.proposedReplacementHostName?.trim() || '';
      if (proposed) {
        const matchedRoster = activeRoster.find(
          (m) => m.name.toLowerCase().trim() === proposed.toLowerCase()
        );
        if (matchedRoster) {
          setReplaceHostKey(matchedRoster.id);
          setReplaceHostName(matchedRoster.name);
          setReplaceHostEmail(matchedRoster.email || '');
          return;
        }
        setReplaceHostKey(CUSTOM_HOST_VALUE);
        setReplaceHostName(proposed);
        setReplaceHostEmail('');
        return;
      }

      // Otherwise pre-select a different active roster host if available, or default to editable current name
      const alternativeHost = activeRoster.find(
        (m) =>
          m.id !== shift.hostRosterId &&
          m.name.toLowerCase().trim() !== shift.hostName.toLowerCase().trim()
      );
      if (alternativeHost) {
        setReplaceHostKey(alternativeHost.id);
        setReplaceHostName(alternativeHost.name);
        setReplaceHostEmail(alternativeHost.email || '');
      } else {
        setReplaceHostKey(CUSTOM_HOST_VALUE);
        setReplaceHostName(shift.hostName);
        setReplaceHostEmail(shift.hostEmail || '');
      }
    } else {
      setReplaceHostKey(CUSTOM_HOST_VALUE);
      setReplaceHostName(shift.proposedReplacementHostName || '');
      setReplaceHostEmail('');
    }
  };

  const handleSelectReplacePreset = (key: string) => {
    setReplaceHostKey(key);
    if (key === SELF_ADMIN_VALUE && currentUser) {
      setReplaceHostName(currentUser.username || currentUser.email);
      setReplaceHostEmail(currentUser.email || '');
    } else if (key === CUSTOM_HOST_VALUE) {
      setReplaceHostEmail('');
    } else {
      const member = rosterMembers.find((r) => r.id === key);
      if (member) {
        setReplaceHostName(member.name);
        setReplaceHostEmail(member.email || '');
      }
    }
  };

  // Detect live overlap for either composer or inline Replace Host panel
  const findOverlapForHost = useCallback(
    (
      excludeShiftId: string | null,
      date: string,
      sTime: string,
      eTime: string,
      hostRosterId: string | undefined,
      hostEmail: string | undefined,
      hostName: string
    ) => {
      if (!date || !sTime || !eTime || sTime === eTime || !hostName.trim()) return null;
      const dStart = toMinutes(sTime);
      const dEndRaw = toMinutes(eTime);
      const dEnd = dEndRaw <= dStart ? dEndRaw + 1440 : dEndRaw;

      return adminShifts.find((s) => {
        if (excludeShiftId && s.id === excludeShiftId) return false;
        if (s.status === 'cancelled' || s.date !== date) return false;
        const sameHost =
          (hostRosterId && s.hostRosterId === hostRosterId) ||
          (hostEmail && s.hostEmail && s.hostEmail.toLowerCase() === hostEmail.toLowerCase()) ||
          s.hostName.toLowerCase().trim() === hostName.toLowerCase().trim();
        if (!sameHost) return false;
        const sStart = toMinutes(s.startTime);
        const sEndRaw = toMinutes(s.endTime);
        const sEnd = sEndRaw <= sStart ? sEndRaw + 1440 : sEndRaw;
        return dStart < sEnd && sStart < dEnd;
      });
    },
    [adminShifts]
  );

  const draftConflict = useMemo(() => {
    if (!composerOpen) return null;
    const rosterId =
      selectedHostKey !== SELF_ADMIN_VALUE && selectedHostKey !== CUSTOM_HOST_VALUE
        ? selectedHostKey
        : undefined;
    return findOverlapForHost(
      editingShiftId,
      shiftDate,
      startTime,
      endTime,
      rosterId,
      hostEmailInput.trim() || undefined,
      hostNameInput.trim()
    );
  }, [
    composerOpen,
    selectedHostKey,
    editingShiftId,
    shiftDate,
    startTime,
    endTime,
    hostEmailInput,
    hostNameInput,
    findOverlapForHost,
  ]);

  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token) {
      onNotice('error', 'Please sign in as an Admin to save shifts.');
      return;
    }

    const hostName = hostNameInput.trim();
    const hostEmail = hostEmailInput.trim();
    let hostRosterId: string | undefined;
    let hostUserId: string | undefined;
    let hostPhone = '';

    if (selectedHostKey === SELF_ADMIN_VALUE && currentUser) {
      hostUserId = currentUser.id;
      hostPhone = currentUser.phone || '';
    } else if (selectedHostKey !== CUSTOM_HOST_VALUE) {
      const member = rosterMembers.find((r) => r.id === selectedHostKey);
      if (member) {
        hostRosterId = member.id;
        hostPhone = member.phone || '';
      }
    }

    let venueId: string | undefined;
    let venueName = '';
    if (selectedVenueKey === CUSTOM_VENUE_VALUE || !selectedVenueKey) {
      venueName = customVenueName.trim();
    } else {
      const venue = venues.find((v) => v.id === selectedVenueKey);
      if (venue) {
        venueId = venue.id;
        venueName = venue.name;
      } else {
        venueName = customVenueName.trim();
      }
    }

    if (hostName.length < 2) {
      onNotice('error', 'Host name must be at least 2 characters.');
      return;
    }
    if (venueName.length < 2) {
      onNotice('error', 'Select a venue or enter a custom venue name.');
      return;
    }
    if (startTime === endTime) {
      onNotice('error', 'End time must be different from start time.');
      return;
    }

    setSavingShift(true);
    try {
      const payload = {
        hostRosterId,
        hostUserId,
        hostName,
        hostEmail,
        hostPhone,
        venueId,
        venueName,
        date: shiftDate,
        startTime,
        endTime,
        showType,
        notes: shiftNotes.trim(),
        repeatWeeks: editingShiftId ? 1 : repeatWeeks,
      };

      const url = editingShiftId
        ? `/api/admin/host-schedules/${encodeURIComponent(editingShiftId)}`
        : '/api/admin/host-schedules';
      const method = editingShiftId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotice('error', data.error || 'Failed to save shift.');
        return;
      }

      if (Array.isArray(data.shifts)) {
        setAdminShifts(data.shifts);
      }
      await fetchSchedules();
      setComposerOpen(false);
      setEditingShiftId(null);

      if (Array.isArray(data.conflicts) && data.conflicts.length > 0) {
        onNotice(
          'success',
          `Shift saved, with ${data.conflicts.length} overlapping host booking(s) flagged for review.`
        );
      } else if (editingShiftId) {
        onNotice('success', `Updated shift for ${hostName} at ${venueName}.`);
      } else {
        const count = Array.isArray(data.createdShifts) ? data.createdShifts.length : 1;
        onNotice(
          'success',
          count > 1
            ? `Scheduled ${count} weekly shifts for ${hostName} at ${venueName}.`
            : `Scheduled ${hostName} at ${venueName} on ${formatShiftDateShort(shiftDate)}.`
        );
      }
    } catch {
      onNotice('error', 'Network error saving shift.');
    } finally {
      setSavingShift(false);
    }
  };

  const handleSubmitReplaceHost = async (shift: HostScheduleShift) => {
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token) return;

    const cleanName = replaceHostName.trim();
    if (canManageSchedule) {
      if (cleanName.length < 2) {
        onNotice('error', 'Enter a replacement host name (at least 2 characters).');
        return;
      }

      let hostRosterId: string | undefined;
      let hostUserId: string | undefined;
      let hostPhone = '';
      if (replaceHostKey === SELF_ADMIN_VALUE && currentUser) {
        hostUserId = currentUser.id;
        hostPhone = currentUser.phone || '';
      } else if (replaceHostKey !== CUSTOM_HOST_VALUE) {
        const member = rosterMembers.find((r) => r.id === replaceHostKey);
        if (member) {
          hostRosterId = member.id;
          hostPhone = member.phone || '';
        }
      }

      setBusyShiftId(shift.id);
      try {
        const res = await fetch(`/api/admin/host-schedules/${encodeURIComponent(shift.id)}/replace-host`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            hostRosterId,
            hostUserId,
            hostName: cleanName,
            hostEmail: replaceHostEmail.trim(),
            hostPhone,
            resetConfirmation: replaceResetConfirm,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          onNotice('error', data.error || 'Could not replace host.');
          return;
        }
        if (Array.isArray(data.shifts)) setAdminShifts(data.shifts);
        setReplacingShiftId(null);
        await fetchSchedules();
        if (Array.isArray(data.conflicts) && data.conflicts.length > 0) {
          onNotice(
            'success',
            `Host replaced with ${cleanName} (note: ${cleanName} has an overlapping booking on ${formatShiftDateShort(shift.date)}).`
          );
        } else {
          onNotice('success', `Host updated to ${cleanName} for ${shift.venueName} (${formatShiftDateShort(shift.date)}).`);
        }
      } catch {
        onNotice('error', 'Network error replacing host.');
      } finally {
        setBusyShiftId(null);
      }
    } else {
      // Assigned Show Host requesting replacement cover
      setBusyShiftId(shift.id);
      try {
        const res = await fetch(`/api/host/my-schedule/${encodeURIComponent(shift.id)}/confirm`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'request_replacement',
            proposedReplacementHostName: cleanName,
            replacementReason: replaceReason.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          onNotice('error', data.error || 'Could not submit replacement request.');
          return;
        }
        setReplacingShiftId(null);
        await fetchSchedules();
        onNotice(
          'success',
          cleanName
            ? `Replacement requested — suggested cover "${cleanName}" sent to your admin.`
            : 'Replacement requested — your admin has been flagged to assign another host.'
        );
      } catch {
        onNotice('error', 'Network error submitting replacement request.');
      } finally {
        setBusyShiftId(null);
      }
    }
  };

  const handleUpdateShiftStatus = async (shiftId: string, status: HostScheduleStatus) => {
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token) return;
    setBusyShiftId(shiftId);
    try {
      const res = await fetch(`/api/admin/host-schedules/${encodeURIComponent(shiftId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotice('error', data.error || 'Could not update shift status.');
        return;
      }
      if (Array.isArray(data.shifts)) setAdminShifts(data.shifts);
      await fetchSchedules();
      onNotice('success', `Shift marked as ${STATUS_LABELS[status]}.`);
    } catch {
      onNotice('error', 'Network error updating shift.');
    } finally {
      setBusyShiftId(null);
    }
  };

  const handleDeleteShift = async (shiftId: string) => {
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token) return;
    setBusyShiftId(shiftId);
    try {
      const res = await fetch(`/api/admin/host-schedules/${encodeURIComponent(shiftId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        onNotice('error', data.error || 'Could not delete shift.');
        return;
      }
      if (Array.isArray(data.shifts)) setAdminShifts(data.shifts);
      setConfirmDeleteId(null);
      await fetchSchedules();
      onNotice('success', 'Shift removed from schedule.');
    } catch {
      onNotice('error', 'Network error deleting shift.');
    } finally {
      setBusyShiftId(null);
    }
  };

  const handleHostConfirmOrNote = async (
    shiftId: string,
    action: 'confirm' | 'unconfirm' | 'note' | 'cancel_replacement',
    hostNote?: string
  ) => {
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token) return;
    setBusyShiftId(shiftId);
    try {
      const res = await fetch(`/api/host/my-schedule/${encodeURIComponent(shiftId)}/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action, hostNote }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotice('error', data.error || 'Could not update shift.');
        return;
      }
      await fetchSchedules();
      if (action === 'confirm') {
        onNotice('success', 'Shift confirmed! Your admin can now see your confirmation.');
      } else if (action === 'unconfirm') {
        onNotice('success', 'Shift set back to awaiting confirmation.');
      } else if (action === 'cancel_replacement') {
        onNotice('success', 'Replacement request cancelled — shift stays assigned to you.');
      } else {
        setExpandedNoteShiftId(null);
        onNotice('success', 'Host note saved to shift.');
      }
    } catch {
      onNotice('error', 'Network error updating your shift.');
    } finally {
      setBusyShiftId(null);
    }
  };

  const todayIso = getTodayIsoDate();

  // Admin computed lists & metrics
  const adminStats = useMemo(() => {
    const upcoming = adminShifts.filter((s) => s.date >= todayIso && s.status !== 'cancelled');
    const confirmed = upcoming.filter((s) => s.status === 'confirmed').length;
    const needsConfirm = upcoming.filter((s) => s.status === 'scheduled').length;
    const replacementRequests = upcoming.filter((s) => s.replacementRequested).length;
    const weekEndIso = addDaysIso(weekStartIso, 6);
    const weekHours = adminShifts
      .filter((s) => s.date >= weekStartIso && s.date <= weekEndIso && s.status !== 'cancelled')
      .reduce((acc, s) => acc + computeShiftHours(s.startTime, s.endTime), 0);
    return {
      upcomingCount: upcoming.length,
      confirmed,
      needsConfirm,
      replacementRequests,
      weekHours: Math.round(weekHours * 10) / 10,
    };
  }, [adminShifts, todayIso, weekStartIso]);

  const uniqueHostsInSchedule = useMemo(() => {
    const names = new Set<string>();
    for (const s of adminShifts) names.add(s.hostName);
    for (const m of rosterMembers) names.add(m.name);
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [adminShifts, rosterMembers]);

  const uniqueVenuesInSchedule = useMemo(() => {
    const names = new Set<string>();
    for (const s of adminShifts) names.add(s.venueName);
    for (const v of venues) names.add(v.name);
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [adminShifts, venues]);

  const filteredAdminShifts = useMemo(() => {
    return adminShifts.filter((s) => {
      if (filterHost !== 'all' && s.hostName !== filterHost) return false;
      if (filterVenue !== 'all' && s.venueName !== filterVenue) return false;
      if (filterStatus === 'upcoming') {
        return s.date >= todayIso && s.status !== 'cancelled' && s.status !== 'completed';
      }
      if (filterStatus === 'replacement') {
        return Boolean(s.replacementRequested) && s.status !== 'cancelled' && s.status !== 'completed';
      }
      if (filterStatus !== 'all' && s.status !== filterStatus) return false;
      return true;
    });
  }, [adminShifts, filterHost, filterVenue, filterStatus, todayIso]);

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const iso = addDaysIso(weekStartIso, i);
      const dayShifts = adminShifts.filter((s) => {
        if (s.date !== iso) return false;
        if (filterHost !== 'all' && s.hostName !== filterHost) return false;
        if (filterVenue !== 'all' && s.venueName !== filterVenue) return false;
        if (filterStatus === 'replacement') return Boolean(s.replacementRequested);
        if (filterStatus !== 'all' && filterStatus !== 'upcoming' && s.status !== filterStatus) return false;
        return true;
      });
      return { iso, shifts: dayShifts };
    });
  }, [weekStartIso, adminShifts, filterHost, filterVenue, filterStatus]);

  // Personal host schedule computed lists
  const myUpcomingShifts = useMemo(
    () => myShifts.filter((s) => s.date >= todayIso && s.status !== 'cancelled' && s.status !== 'completed'),
    [myShifts, todayIso]
  );

  const myPastShifts = useMemo(
    () =>
      myShifts
        .filter((s) => s.date < todayIso || s.status === 'completed' || s.status === 'cancelled')
        .slice()
        .reverse(),
    [myShifts, todayIso]
  );

  const nextMyShift = myUpcomingShifts[0] || null;

  const handleCopyWeeklySchedule = async () => {
    const weekEndIso = addDaysIso(weekStartIso, 6);
    const inWeek = adminShifts.filter(
      (s) => s.date >= weekStartIso && s.date <= weekEndIso && s.status !== 'cancelled'
    );
    const header = `ShowDrive Host Schedule (${formatShiftDateShort(weekStartIso)} – ${formatShiftDateShort(weekEndIso)})`;
    const body =
      inWeek.length === 0
        ? 'No active shifts scheduled this week.'
        : inWeek
            .map(
              (s) =>
                `• ${formatShiftDateShort(s.date)} | ${formatTime12h(s.startTime)}–${formatTime12h(s.endTime)} | ${s.venueName} | Host: ${s.hostName} (${SHOW_TYPE_LABELS[s.showType]})${
                  s.replacementRequested
                    ? ' [Replacement Needed]'
                    : s.status === 'confirmed'
                    ? ' ✓'
                    : ' [Unconfirmed]'
                }`
            )
            .join('\n');
    try {
      await navigator.clipboard.writeText(`${header}\n${body}`);
      setCopiedWeek(true);
      onNotice('success', 'Weekly schedule copied to clipboard — ready to paste into SMS or WhatsApp.');
      window.setTimeout(() => setCopiedWeek(false), 2000);
    } catch {
      onNotice('error', 'Clipboard access unavailable.');
    }
  };

  // Shared Inline Replace Host Panel renderer (adapts cleanly for Admin direct reassignment vs Host replacement request)
  const renderReplaceHostPanel = (shift: HostScheduleShift) => {
    const busy = busyShiftId === shift.id;
    const replaceRosterId =
      replaceHostKey !== SELF_ADMIN_VALUE && replaceHostKey !== CUSTOM_HOST_VALUE
        ? replaceHostKey
        : undefined;
    const replaceOverlap = canManageSchedule
      ? findOverlapForHost(
          shift.id,
          shift.date,
          shift.startTime,
          shift.endTime,
          replaceRosterId,
          replaceHostEmail.trim() || undefined,
          replaceHostName.trim()
        )
      : null;

    return (
      <div className="p-3.5 rounded-lg bg-neutral-900 border border-neutral-700/80 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-white flex items-center gap-1.5">
            <ArrowLeftRight className="w-3.5 h-3.5 text-cyan-400" />
            <span>
              {canManageSchedule
                ? `Replace Host — Currently ${shift.hostName}`
                : 'Request Host Replacement / Shift Cover'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setReplacingShiftId(null)}
            className="text-neutral-400 hover:text-white cursor-pointer"
            aria-label="Close replacement editor"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {canManageSchedule ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-neutral-400 block">
                  Pick From Roster (Optional)
                </label>
                <select
                  value={replaceHostKey}
                  onChange={(e) => handleSelectReplacePreset(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-white focus:outline-none focus:border-cyan-500"
                >
                  <option value={CUSTOM_HOST_VALUE}>Edit / Enter Name Manually</option>
                  {activeRoster.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} {m.assignedVenue ? `(${m.assignedVenue})` : ''}
                    </option>
                  ))}
                  {currentUser && (
                    <option value={SELF_ADMIN_VALUE}>
                      {currentUser.username || currentUser.email} (Me / Admin)
                    </option>
                  )}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-neutral-400 block">
                  New Host Name (Editable)
                </label>
                <input
                  type="text"
                  value={replaceHostName}
                  onChange={(e) => setReplaceHostName(e.target.value)}
                  placeholder="Type replacement host name..."
                  maxLength={80}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-neutral-400 block">
                  Host Email <span className="text-neutral-500">(optional)</span>
                </label>
                <input
                  type="email"
                  value={replaceHostEmail}
                  onChange={(e) => setReplaceHostEmail(e.target.value)}
                  placeholder="host@example.com"
                  maxLength={150}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {replaceOverlap && (
              <div className="px-2.5 py-2 rounded-lg bg-amber-950/40 border border-amber-700/60 text-xs text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>
                  Warning: <strong>{replaceOverlap.hostName}</strong> is already booked at{' '}
                  <strong>{replaceOverlap.venueName}</strong> ({formatTime12h(replaceOverlap.startTime)}–
                  {formatTime12h(replaceOverlap.endTime)}).
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <label className="inline-flex items-center gap-2 text-xs text-neutral-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={replaceResetConfirm}
                  onChange={(e) => setReplaceResetConfirm(e.target.checked)}
                  className="rounded border-neutral-700 bg-neutral-950 text-cyan-500 focus:ring-0"
                />
                <span>Require replacement host to confirm shift</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReplacingShiftId(null)}
                  className="px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy || replaceHostName.trim().length < 2}
                  onClick={() => handleSubmitReplaceHost(shift)}
                  className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {busy ? 'Replacing...' : 'Save Host Replacement'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-neutral-400">
              Need someone else to cover this gig? Enter a suggested replacement host name (if you have one) and a quick
              note — your admin will see this shift flagged for replacement right away.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-neutral-400 block">
                  Suggested Replacement Host Name <span className="text-neutral-500">(optional)</span>
                </label>
                <input
                  type="text"
                  value={replaceHostName}
                  onChange={(e) => setReplaceHostName(e.target.value)}
                  placeholder="e.g. DJ Jordan"
                  maxLength={80}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-neutral-400 block">Reason / Shift Change Note</label>
                <input
                  type="text"
                  value={replaceReason}
                  onChange={(e) => setReplaceReason(e.target.value)}
                  placeholder="e.g. Out of town — Jordan offered to cover"
                  maxLength={240}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReplacingShiftId(null)}
                className="px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSubmitReplaceHost(shift)}
                className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                {busy ? 'Submitting...' : 'Submit Replacement Request'}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  if (!currentUser) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-white">Host Schedule</h2>
          <p className="text-xs text-neutral-400 mt-1">
            View your upcoming venue bookings, confirm shifts, or manage the team schedule.
          </p>
        </div>
        <div className="pt-6 border-t border-neutral-800 space-y-3">
          <p className="text-sm text-neutral-300">
            Sign in with your Host or Admin account (or Venue Host Code) to view and manage scheduled shifts.
          </p>
          <button
            type="button"
            onClick={onOpenAuthModal}
            className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap"
          >
            Sign In to View Schedule
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* HEADER + ADMIN/HOST MODE SWITCHER */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-white">
            {sectionMode === 'admin' ? 'Host Schedule Manager' : 'My Host Schedule'}
          </h2>
          <p className="text-xs text-neutral-400 mt-1">
            {sectionMode === 'admin'
              ? 'Assign hosts to venues, schedule recurring weekly gigs, replace hosts on shift changes, and track confirmations.'
              : 'Your upcoming ShowDrive shifts, venue booth notes, host replacement requests, confirmations, and calendar exports.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageSchedule && (
            <div className="inline-flex rounded-lg bg-neutral-900 border border-neutral-800 p-0.5">
              <button
                type="button"
                onClick={() => setSectionMode('admin')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                  sectionMode === 'admin'
                    ? 'bg-neutral-800 text-white'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Admin Schedule ({adminStats.upcomingCount})
              </button>
              <button
                type="button"
                onClick={() => setSectionMode('host')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                  sectionMode === 'host'
                    ? 'bg-neutral-800 text-white'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                My Shifts ({myUpcomingShifts.length})
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={fetchSchedules}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-medium text-neutral-300 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* ADMIN SCHEDULE BUILDER MODE                                       */}
      {/* ================================================================= */}
      {sectionMode === 'admin' && canManageSchedule && (
        <div className="space-y-6">
          {/* Flat KPI Strip */}
          <div className="pt-4 border-t border-neutral-800 grid grid-cols-2 sm:grid-cols-4 gap-5">
            <div>
              <div className="text-xs text-neutral-500">Upcoming Shifts</div>
              <div className="text-2xl font-mono font-semibold text-white mt-1 tabular-nums">
                {adminStats.upcomingCount}
              </div>
            </div>
            <div>
              <div className="text-xs text-neutral-500">Confirmed</div>
              <div className="text-2xl font-mono font-semibold text-emerald-400 mt-1 tabular-nums">
                {adminStats.confirmed}
              </div>
            </div>
            <div>
              <div className="text-xs text-neutral-500">
                {adminStats.replacementRequests > 0 ? 'Needs Replacement' : 'Awaiting Confirm'}
              </div>
              <div
                className={`text-2xl font-mono font-semibold mt-1 tabular-nums ${
                  adminStats.replacementRequests > 0 ? 'text-rose-400' : 'text-amber-400'
                }`}
              >
                {adminStats.replacementRequests > 0
                  ? adminStats.replacementRequests
                  : adminStats.needsConfirm}
              </div>
            </div>
            <div>
              <div className="text-xs text-neutral-500">Selected Week Hrs</div>
              <div className="text-2xl font-mono font-semibold text-cyan-400 mt-1 tabular-nums">
                {adminStats.weekHours}h
              </div>
            </div>
          </div>

          {/* Primary Action & Filter Toolbar */}
          <div className="pt-4 border-t border-neutral-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => (composerOpen && !editingShiftId ? setComposerOpen(false) : openNewShiftComposer())}
                className="px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Schedule Shift</span>
              </button>

              <button
                type="button"
                onClick={handleCopyWeeklySchedule}
                className="px-3 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-200 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                title="Copy the selected week's lineup formatted for SMS or group chat"
              >
                {copiedWeek ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-neutral-400" />
                )}
                <span>{copiedWeek ? 'Copied Lineup' : 'Copy Week Text'}</span>
              </button>

              {onOpenRosterTab && (
                <button
                  type="button"
                  onClick={onOpenRosterTab}
                  className="px-3 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-medium text-neutral-300 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <UserCheck className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Host Roster ({activeRoster.length})</span>
                </button>
              )}
            </div>

            <div className="inline-flex rounded-lg bg-neutral-900 border border-neutral-800 p-0.5">
              <button
                type="button"
                onClick={() => setAdminLayout('list')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  adminLayout === 'list' ? 'bg-neutral-800 text-white' : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>List</span>
              </button>
              <button
                type="button"
                onClick={() => setAdminLayout('week')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  adminLayout === 'week' ? 'bg-neutral-800 text-white' : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Week Grid</span>
              </button>
            </div>
          </div>

          {/* CREATE / EDIT SHIFT COMPOSER */}
          {composerOpen && (
            <form
              onSubmit={handleSaveShift}
              className="p-4 rounded-xl bg-neutral-900/80 border border-neutral-800 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-white flex items-center gap-2">
                  <CalendarPlus className="w-4 h-4 text-cyan-400" />
                  <span>{editingShiftId ? 'Edit Scheduled Shift' : 'Schedule New Host Shift'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setComposerOpen(false);
                    setEditingShiftId(null);
                  }}
                  className="p-1 text-neutral-400 hover:text-white cursor-pointer"
                  aria-label="Close shift composer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Host Preset Selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-neutral-300 block">Host Roster Preset</label>
                  <select
                    value={selectedHostKey}
                    onChange={(e) => handleSelectComposerHostPreset(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-white focus:outline-none focus:border-cyan-500"
                  >
                    {activeRoster.length > 0 && (
                      <optgroup label="Active Host Roster">
                        {activeRoster.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} {m.assignedVenue ? `(${m.assignedVenue})` : ''}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Other">
                      <option value={SELF_ADMIN_VALUE}>
                        {currentUser.username || currentUser.email} (Me / Admin)
                      </option>
                      <option value={CUSTOM_HOST_VALUE}>Custom / Guest Host...</option>
                    </optgroup>
                  </select>
                </div>

                {/* Always-Editable Host Name */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-neutral-300 block">Host Name (Editable)</label>
                  <input
                    type="text"
                    required
                    value={hostNameInput}
                    onChange={(e) => setHostNameInput(e.target.value)}
                    placeholder="e.g. DJ Maya"
                    maxLength={80}
                    className="w-full px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                {/* Host Email */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-neutral-300 block">
                    Host Email <span className="text-neutral-500">(optional, links to host login)</span>
                  </label>
                  <input
                    type="email"
                    value={hostEmailInput}
                    onChange={(e) => setHostEmailInput(e.target.value)}
                    placeholder="host@example.com"
                    maxLength={150}
                    className="w-full px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                {/* Venue Selection */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-neutral-300 block">Venue</label>
                  <select
                    value={selectedVenueKey}
                    onChange={(e) => setSelectedVenueKey(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-white focus:outline-none focus:border-cyan-500"
                  >
                    {venues.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                    <option value={CUSTOM_VENUE_VALUE}>Custom Venue Name...</option>
                  </select>
                </div>

                {/* Custom Venue field if selected */}
                {(selectedVenueKey === CUSTOM_VENUE_VALUE || venues.length === 0) && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-xs font-medium text-neutral-300 block">Custom Venue Name</label>
                    <input
                      type="text"
                      required
                      value={customVenueName}
                      onChange={(e) => setCustomVenueName(e.target.value)}
                      placeholder="e.g. The Copper Mug Pub & Grill"
                      maxLength={100}
                      className="w-full px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-neutral-300 block">Date</label>
                  <input
                    type="date"
                    required
                    value={shiftDate}
                    onChange={(e) => setShiftDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-white font-mono tabular-nums focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-neutral-300 block">Start Time</label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-white font-mono tabular-nums focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-neutral-300 block">
                    End Time <span className="text-neutral-500 font-mono">({computeShiftHours(startTime, endTime)}h)</span>
                  </label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-white font-mono tabular-nums focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-neutral-300 block">Show Format</label>
                  <select
                    value={showType}
                    onChange={(e) => setShowType(e.target.value as HostScheduleShowType)}
                    className="w-full px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-white focus:outline-none focus:border-cyan-500"
                  >
                    {(Object.keys(SHOW_TYPE_LABELS) as HostScheduleShowType[]).map((key) => (
                      <option key={key} value={key}>
                        {SHOW_TYPE_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className={`space-y-1.5 ${editingShiftId ? 'sm:col-span-3' : 'sm:col-span-2'}`}>
                  <label className="text-xs font-medium text-neutral-300 block">Booth / Load-In Notes</label>
                  <input
                    type="text"
                    value={shiftNotes}
                    onChange={(e) => setShiftNotes(e.target.value)}
                    placeholder="Load-in 7:30 PM, bring 2 wireless mics, 90s theme night..."
                    maxLength={300}
                    className="w-full px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>
                {!editingShiftId && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-neutral-300 block">Repeat Weekly</label>
                    <select
                      value={repeatWeeks}
                      onChange={(e) => setRepeatWeeks(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-white focus:outline-none focus:border-cyan-500"
                    >
                      <option value={1}>Single Shift</option>
                      <option value={2}>Repeat 2 Weeks</option>
                      <option value={4}>Repeat 4 Weeks</option>
                      <option value={6}>Repeat 6 Weeks</option>
                      <option value={8}>Repeat 8 Weeks</option>
                    </select>
                  </div>
                )}
              </div>

              {draftConflict && (
                <div className="px-3 py-2.5 rounded-lg bg-amber-950/40 border border-amber-700/60 text-xs text-amber-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    Overlap detected: <strong>{draftConflict.hostName}</strong> is already booked at{' '}
                    <strong>{draftConflict.venueName}</strong> ({formatTime12h(draftConflict.startTime)}–
                    {formatTime12h(draftConflict.endTime)}) on {formatShiftDateShort(draftConflict.date)}.
                  </span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setComposerOpen(false);
                    setEditingShiftId(null);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-300 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingShift}
                  className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {savingShift
                    ? 'Saving...'
                    : editingShiftId
                    ? 'Save Changes'
                    : repeatWeeks > 1
                    ? `Schedule ${repeatWeeks} Weekly Shifts`
                    : 'Add to Schedule'}
                </button>
              </div>
            </form>
          )}

          {/* FILTERS ROW */}
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={filterHost}
              onChange={(e) => setFilterHost(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-neutral-200 focus:outline-none focus:border-cyan-500"
            >
              <option value="all">All Hosts</option>
              {uniqueHostsInSchedule.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>

            <select
              value={filterVenue}
              onChange={(e) => setFilterVenue(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-neutral-200 focus:outline-none focus:border-cyan-500"
            >
              <option value="all">All Venues</option>
              {uniqueVenuesInSchedule.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) =>
                setFilterStatus(e.target.value as 'upcoming' | 'replacement' | 'all' | HostScheduleStatus)
              }
              className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-neutral-200 focus:outline-none focus:border-cyan-500"
            >
              <option value="upcoming">Upcoming Active</option>
              <option value="replacement">
                Needs Replacement{adminStats.replacementRequests > 0 ? ` (${adminStats.replacementRequests})` : ''}
              </option>
              <option value="all">All Statuses</option>
              <option value="scheduled">Awaiting Confirm</option>
              <option value="confirmed">Confirmed</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          {/* ADMIN LIST VIEW */}
          {adminLayout === 'list' ? (
            filteredAdminShifts.length === 0 ? (
              <div className="py-10 border-t border-neutral-800 text-center space-y-2">
                <CalendarDays className="w-7 h-7 text-neutral-600 mx-auto" />
                <div className="text-sm font-medium text-neutral-300">No shifts match this filter</div>
                <p className="text-xs text-neutral-500 max-w-md mx-auto">
                  Schedule your first host shift to populate the venue calendar and automatically display it in each
                  assigned host&apos;s Settings panel.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-neutral-800 border-t border-b border-neutral-800">
                {filteredAdminShifts.map((shift) => {
                  const busy = busyShiftId === shift.id;
                  const hours = computeShiftHours(shift.startTime, shift.endTime);
                  const isActiveShift = shift.status !== 'cancelled' && shift.status !== 'completed';
                  const isReplacing = replacingShiftId === shift.id;

                  return (
                    <div
                      key={shift.id}
                      className={`py-3.5 space-y-3 ${shift.status === 'cancelled' ? 'opacity-55' : ''}`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                            <span className="font-mono font-semibold text-white tabular-nums">
                              {formatShiftDateShort(shift.date)}
                            </span>
                            <span className="text-neutral-600">·</span>
                            <span className="font-mono text-xs text-cyan-300 tabular-nums">
                              {formatTime12h(shift.startTime)} – {formatTime12h(shift.endTime)} ({hours}h)
                            </span>
                            <span className="text-neutral-600">·</span>
                            <span
                              className={`text-xs font-medium ${
                                shift.replacementRequested
                                  ? 'text-rose-400'
                                  : shift.status === 'confirmed'
                                  ? 'text-emerald-400'
                                  : shift.status === 'completed'
                                  ? 'text-neutral-400'
                                  : shift.status === 'cancelled'
                                  ? 'text-rose-400'
                                  : 'text-amber-400'
                              }`}
                            >
                              {shift.replacementRequested ? 'Replacement Requested' : STATUS_LABELS[shift.status]}
                            </span>
                          </div>

                          <div className="text-xs text-neutral-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-semibold text-white">{shift.hostName}</span>
                            {shift.replacedFromHostName && (
                              <span className="text-neutral-500">
                                (covering for {shift.replacedFromHostName})
                              </span>
                            )}
                            <span className="text-neutral-600">at</span>
                            <span className="text-neutral-200">{shift.venueName}</span>
                            <span className="text-neutral-600">·</span>
                            <span className="text-neutral-400">{SHOW_TYPE_LABELS[shift.showType]}</span>
                          </div>

                          {shift.replacementRequested && (
                            <div className="text-xs text-amber-300 pt-0.5">
                              Shift change requested
                              {shift.proposedReplacementHostName
                                ? ` · Suggested cover: ${shift.proposedReplacementHostName}`
                                : ''}
                              {shift.replacementReason ? ` — "${shift.replacementReason}"` : ''}
                            </div>
                          )}

                          {(shift.notes || shift.hostNote) && (
                            <div className="text-xs text-neutral-400 space-y-0.5 pt-0.5">
                              {shift.notes && <div>Booth notes: {shift.notes}</div>}
                              {shift.hostNote && (
                                <div className="text-cyan-300/90">Host reply: &ldquo;{shift.hostNote}&rdquo;</div>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {isActiveShift && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => openReplaceHostPanel(shift)}
                              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                                shift.replacementRequested
                                  ? 'bg-amber-600 hover:bg-amber-500 border-amber-500 text-white font-semibold'
                                  : isReplacing
                                  ? 'bg-cyan-600/20 border-cyan-500 text-cyan-200'
                                  : 'bg-neutral-900 hover:bg-neutral-800 border-neutral-700 text-neutral-200'
                              }`}
                              title="Replace host or edit host name for this shift"
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5" />
                              <span>Replace Host</span>
                            </button>
                          )}

                          {shift.status === 'scheduled' && !shift.replacementRequested && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleUpdateShiftStatus(shift.id, 'confirmed')}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-950/40 hover:bg-emerald-900/50 border border-emerald-700/60 text-xs font-medium text-emerald-300 transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              Confirm
                            </button>
                          )}
                          {shift.status === 'confirmed' && !shift.replacementRequested && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleUpdateShiftStatus(shift.id, 'completed')}
                              className="px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-200 transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              Complete
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openEditShiftComposer(shift)}
                            className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-white transition cursor-pointer"
                            title="Edit full shift details"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadShiftsIcs([shift], `showdrive-${shift.date}-${shift.id}.ics`)}
                            className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-cyan-300 transition cursor-pointer"
                            title="Download .ics calendar invite"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteId === shift.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleDeleteShift(shift.id)}
                                className="px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-md bg-neutral-800 text-neutral-300 text-xs cursor-pointer"
                              >
                                Keep
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmDeleteId(shift.id)}
                              className="p-1.5 rounded-lg bg-neutral-900 hover:bg-rose-950/60 border border-neutral-800 hover:border-rose-700/60 text-neutral-400 hover:text-rose-300 transition cursor-pointer"
                              title="Delete shift"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isReplacing && renderReplaceHostPanel(shift)}
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            /* ADMIN 7-DAY WEEKLY CALENDAR GRID */
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-mono font-semibold text-neutral-200 tabular-nums">
                  {formatShiftDateShort(weekStartIso)} — {formatShiftDateShort(addDaysIso(weekStartIso, 6))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setWeekStartIso((w) => addDaysIso(w, -7))}
                    className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 cursor-pointer"
                    aria-label="Previous week"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setWeekStartIso(getMondayOfWeek(getTodayIsoDate()))}
                    className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-medium text-neutral-300 cursor-pointer"
                  >
                    This Week
                  </button>
                  <button
                    type="button"
                    onClick={() => setWeekStartIso((w) => addDaysIso(w, 7))}
                    className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 cursor-pointer"
                    aria-label="Next week"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2">
                {weekDays.map(({ iso, shifts }) => {
                  const isToday = iso === todayIso;
                  return (
                    <div
                      key={iso}
                      className={`rounded-lg border p-2.5 min-h-[140px] flex flex-col gap-2 ${
                        isToday
                          ? 'bg-neutral-900/90 border-cyan-500/60'
                          : 'bg-neutral-950 border-neutral-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 pb-1.5 border-b border-neutral-800/80">
                        <span
                          className={`text-xs font-mono font-semibold tabular-nums ${
                            isToday ? 'text-cyan-400' : 'text-neutral-300'
                          }`}
                        >
                          {formatShiftDateShort(iso)}
                        </span>
                        <button
                          type="button"
                          onClick={() => openNewShiftComposer(iso)}
                          className="p-0.5 text-neutral-500 hover:text-cyan-400 cursor-pointer"
                          title={`Schedule shift on ${iso}`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {shifts.length === 0 ? (
                        <div className="text-[11px] text-neutral-600 py-3 text-center">Open</div>
                      ) : (
                        <div className="space-y-1.5">
                          {shifts.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => openEditShiftComposer(s)}
                              className={`w-full text-left p-2 rounded-md border text-[11px] transition cursor-pointer ${
                                s.replacementRequested
                                  ? 'bg-amber-950/35 border-amber-600/70 hover:border-amber-400'
                                  : s.status === 'confirmed'
                                  ? 'bg-emerald-950/30 border-emerald-800/60 hover:border-emerald-600'
                                  : s.status === 'cancelled'
                                  ? 'bg-neutral-900/40 border-neutral-800 opacity-50'
                                  : 'bg-neutral-900 border-neutral-800 hover:border-cyan-500/60'
                              }`}
                            >
                              <div className="font-mono text-cyan-300 tabular-nums truncate">
                                {formatTime12h(s.startTime)}
                              </div>
                              <div className="font-semibold text-white truncate mt-0.5">{s.hostName}</div>
                              <div className="text-neutral-400 truncate">{s.venueName}</div>
                              {s.replacementRequested && (
                                <div className="text-[10px] text-amber-300 font-medium mt-0.5 truncate">
                                  Replacement needed
                                </div>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* PERSONAL HOST SCHEDULE MODE (HOST SETTINGS)                       */}
      {/* ================================================================= */}
      {sectionMode === 'host' && (
        <div className="space-y-6">
          {/* Next Upcoming Shift Spotlight */}
          {nextMyShift ? (
            <div className="p-4 rounded-xl bg-neutral-900/80 border border-neutral-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-medium text-cyan-400">
                  Next Upcoming Shift · {formatRelativeDayLabel(nextMyShift.date)}
                </div>
                <span
                  className={`text-xs font-semibold ${
                    nextMyShift.replacementRequested
                      ? 'text-amber-400'
                      : nextMyShift.status === 'confirmed'
                      ? 'text-emerald-400'
                      : 'text-amber-400'
                  }`}
                >
                  {nextMyShift.replacementRequested
                    ? 'Replacement Requested'
                    : nextMyShift.status === 'confirmed'
                    ? 'Confirmed'
                    : 'Awaiting Your Confirmation'}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-base font-semibold text-white flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>{nextMyShift.venueName}</span>
                  </div>
                  <div className="text-xs text-neutral-300 font-mono tabular-nums flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="w-3.5 h-3.5 text-neutral-500" />
                      {formatShiftDateShort(nextMyShift.date)}
                    </span>
                    <span className="text-neutral-600">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-neutral-500" />
                      {formatTime12h(nextMyShift.startTime)} – {formatTime12h(nextMyShift.endTime)} (
                      {computeShiftHours(nextMyShift.startTime, nextMyShift.endTime)}h)
                    </span>
                    <span className="text-neutral-600">·</span>
                    <span className="font-sans text-neutral-300">{SHOW_TYPE_LABELS[nextMyShift.showType]}</span>
                  </div>
                  {nextMyShift.notes && (
                    <div className="text-xs text-neutral-400 pt-1">Booth Notes: {nextMyShift.notes}</div>
                  )}
                  {nextMyShift.replacementRequested && (
                    <div className="text-xs text-amber-300 pt-1">
                      Replacement requested
                      {nextMyShift.proposedReplacementHostName
                        ? ` · Suggested host: ${nextMyShift.proposedReplacementHostName}`
                        : ''}
                      {nextMyShift.replacementReason ? ` — "${nextMyShift.replacementReason}"` : ''}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {nextMyShift.status !== 'confirmed' ? (
                    <button
                      type="button"
                      disabled={busyShiftId === nextMyShift.id}
                      onClick={() => handleHostConfirmOrNote(nextMyShift.id, 'confirm')}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Confirm Shift</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyShiftId === nextMyShift.id}
                      onClick={() => handleHostConfirmOrNote(nextMyShift.id, 'unconfirm')}
                      className="px-3 py-2 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-300 transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      Confirmed ✓
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busyShiftId === nextMyShift.id}
                    onClick={() => openReplaceHostPanel(nextMyShift)}
                    className="px-3 py-2 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-amber-300 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>Replace Host</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      downloadShiftsIcs([nextMyShift], `showdrive-shift-${nextMyShift.date}.ics`)
                    }
                    className="px-3 py-2 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-200 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Calendar</span>
                  </button>
                </div>
              </div>

              {replacingShiftId === nextMyShift.id && renderReplaceHostPanel(nextMyShift)}
            </div>
          ) : (
            <div className="py-8 border-t border-b border-neutral-800 text-center space-y-2">
              <CalendarDays className="w-7 h-7 text-neutral-600 mx-auto" />
              <div className="text-sm font-medium text-neutral-300">No upcoming shifts assigned to you yet</div>
              <p className="text-xs text-neutral-500 max-w-md mx-auto">
                When your admin schedules you for a venue show, it will appear here automatically so you can confirm,
                request a host replacement if plans change, and export it to your calendar.
              </p>
            </div>
          )}

          {/* Timeline Toggle & Bulk Calendar Export */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-lg bg-neutral-900 border border-neutral-800 p-0.5">
              <button
                type="button"
                onClick={() => setHostTimelineFilter('upcoming')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                  hostTimelineFilter === 'upcoming'
                    ? 'bg-neutral-800 text-white'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Upcoming ({myUpcomingShifts.length})
              </button>
              <button
                type="button"
                onClick={() => setHostTimelineFilter('past')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                  hostTimelineFilter === 'past'
                    ? 'bg-neutral-800 text-white'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Past &amp; History ({myPastShifts.length})
              </button>
            </div>

            {myUpcomingShifts.length > 0 && (
              <button
                type="button"
                onClick={() => downloadShiftsIcs(myUpcomingShifts, `showdrive-my-schedule-${todayIso}.ics`)}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-200 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-cyan-400" />
                <span>Export All Upcoming (.ics)</span>
              </button>
            )}
          </div>

          {/* Personal Shift Rows */}
          {(hostTimelineFilter === 'upcoming' ? myUpcomingShifts : myPastShifts).length > 0 && (
            <div className="divide-y divide-neutral-800 border-t border-b border-neutral-800">
              {(hostTimelineFilter === 'upcoming' ? myUpcomingShifts : myPastShifts).map((shift) => {
                const busy = busyShiftId === shift.id;
                const isNoteOpen = expandedNoteShiftId === shift.id;
                const isReplacing = replacingShiftId === shift.id && nextMyShift?.id !== shift.id;
                const draftVal = noteDrafts[shift.id] ?? shift.hostNote ?? '';
                const isActiveShift = shift.status !== 'cancelled' && shift.status !== 'completed';

                return (
                  <div key={shift.id} className="py-3.5 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                          <span className="font-mono font-semibold text-white tabular-nums">
                            {formatShiftDateShort(shift.date)}
                          </span>
                          <span className="text-neutral-600">·</span>
                          <span className="font-mono text-xs text-cyan-300 tabular-nums">
                            {formatTime12h(shift.startTime)} – {formatTime12h(shift.endTime)}
                          </span>
                          <span className="text-neutral-600">·</span>
                          <span
                            className={`text-xs font-medium ${
                              shift.replacementRequested
                                ? 'text-amber-400'
                                : shift.status === 'confirmed'
                                ? 'text-emerald-400'
                                : shift.status === 'completed'
                                ? 'text-neutral-400'
                                : shift.status === 'cancelled'
                                ? 'text-rose-400'
                                : 'text-amber-400'
                            }`}
                          >
                            {shift.replacementRequested ? 'Replacement Requested' : STATUS_LABELS[shift.status]}
                          </span>
                        </div>

                        <div className="text-xs text-neutral-300 flex flex-wrap items-center gap-x-2">
                          <span className="font-semibold text-white">{shift.venueName}</span>
                          <span className="text-neutral-600">·</span>
                          <span className="text-neutral-400">{SHOW_TYPE_LABELS[shift.showType]}</span>
                          <span className="text-neutral-600">·</span>
                          <span className="text-neutral-500 font-mono tabular-nums">
                            {computeShiftHours(shift.startTime, shift.endTime)}h
                          </span>
                        </div>

                        {shift.notes && (
                          <div className="text-xs text-neutral-400">Booth Notes: {shift.notes}</div>
                        )}
                        {shift.replacementRequested && (
                          <div className="text-xs text-amber-300">
                            Replacement requested
                            {shift.proposedReplacementHostName
                              ? ` · Suggested host: ${shift.proposedReplacementHostName}`
                              : ''}
                            {shift.replacementReason ? ` — "${shift.replacementReason}"` : ''}
                          </div>
                        )}
                        {shift.hostNote && !isNoteOpen && (
                          <div className="text-xs text-cyan-300/90">Your Note: &ldquo;{shift.hostNote}&rdquo;</div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {isActiveShift && shift.status !== 'confirmed' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleHostConfirmOrNote(shift.id, 'confirm')}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            Confirm
                          </button>
                        )}
                        {isActiveShift && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openReplaceHostPanel(shift)}
                            className="px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-medium text-amber-300 flex items-center gap-1 transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                            title="Replace host or request a shift swap"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                            <span>Replace Host</span>
                          </button>
                        )}
                        {isActiveShift && shift.replacementRequested && !canManageSchedule && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleHostConfirmOrNote(shift.id, 'cancel_replacement')}
                            className="px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-medium text-neutral-300 transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            Keep Shift
                          </button>
                        )}
                        {isActiveShift && (
                          <button
                            type="button"
                            onClick={() => {
                              setNoteDrafts((prev) => ({ ...prev, [shift.id]: shift.hostNote || '' }));
                              setReplacingShiftId(null);
                              setExpandedNoteShiftId(isNoteOpen ? null : shift.id);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-medium text-neutral-300 flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-neutral-400" />
                            <span>{shift.hostNote ? 'Edit Note' : 'Note'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => downloadShiftsIcs([shift], `showdrive-shift-${shift.date}.ics`)}
                          className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-cyan-300 transition cursor-pointer"
                          title="Add to calendar (.ics)"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isReplacing && renderReplaceHostPanel(shift)}

                    {isNoteOpen && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          value={draftVal}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({ ...prev, [shift.id]: e.target.value }))
                          }
                          placeholder="Leave a note for your admin (e.g. Need extra wireless mic or arriving early)..."
                          maxLength={240}
                          className="flex-1 px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleHostConfirmOrNote(shift.id, 'note', draftVal)}
                          className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          Save Note
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
