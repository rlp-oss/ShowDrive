import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deriveAuthMethod,
  generateVenueHostCode,
  normalizePhoneDigits,
  normalizeVenueHostCode,
  phoneNumbersMatch,
} from '../../server/core/hostRosterUtils';
import {
  addDaysToIsoDate,
  isValidIsoDate,
  isValidTimeHHMM,
  sanitizeStoredScheduleShift,
  shiftsBelongToSameHost,
  shiftsOverlapInTime,
  sortHostSchedules,
} from '../../server/core/scheduleUtils';
import {
  formatClock,
  getSourceLabel,
  isProgrammaticallyMixable,
  STARTER_DJ_TRACKS,
} from '../audio/dualDeckHelpers';

test('generateVenueHostCode generates SDH-XXXX-XXXX format', () => {
  const code = generateVenueHostCode();
  assert.match(code, /^SDH-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
});

test('phone normalization and matching handles North American country code', () => {
  assert.equal(normalizePhoneDigits('+1 (416) 555-0199'), '14165550199');
  assert.equal(phoneNumbersMatch('14165550199', '4165550199'), true);
  assert.equal(phoneNumbersMatch('4165550199', '9055550199'), false);
  assert.equal(normalizeVenueHostCode(' sdh-abcd-1234 '), 'SDH-ABCD-1234');
  assert.equal(deriveAuthMethod('host@showdrive.ca', '4165550199'), 'both');
  assert.equal(deriveAuthMethod('host@showdrive.ca', ''), 'google_or_email');
  assert.equal(deriveAuthMethod('', '4165550199'), 'qr_phone');
});

test('schedule date/time validation and overnight shift overlap detection', () => {
  assert.equal(isValidIsoDate('2026-12-18'), true);
  assert.equal(isValidIsoDate('2026-02-30'), false);
  assert.equal(isValidTimeHHMM('21:30'), true);
  assert.equal(isValidTimeHHMM('24:00'), false);
  assert.equal(addDaysToIsoDate('2026-12-31', 1), '2027-01-01');

  assert.equal(
    shiftsOverlapInTime(
      { date: '2026-12-18', startTime: '21:00', endTime: '02:00' },
      { date: '2026-12-18', startTime: '23:30', endTime: '01:00' }
    ),
    true
  );
  assert.equal(
    shiftsOverlapInTime(
      { date: '2026-12-18', startTime: '18:00', endTime: '21:00' },
      { date: '2026-12-18', startTime: '21:00', endTime: '23:00' }
    ),
    false
  );
});

test('sanitizeStoredScheduleShift validates inputs and sorts chronologically', () => {
  const s1 = sanitizeStoredScheduleShift({
    date: '2026-12-20',
    startTime: '20:00',
    endTime: '23:00',
    hostName: 'Alex',
    venueName: 'The Crown',
    showType: 'karaoke',
    status: 'confirmed',
  });
  const s2 = sanitizeStoredScheduleShift({
    date: '2026-12-19',
    startTime: '21:00',
    endTime: '23:30',
    hostName: 'Alex',
    venueName: 'The Crown',
  });
  const invalid = sanitizeStoredScheduleShift({ date: 'bad', hostName: 'Alex', venueName: 'X' });
  assert.ok(s1 && s2);
  assert.equal(invalid, null);
  assert.equal(shiftsBelongToSameHost(s1, s2), true);
  const sorted = sortHostSchedules([s1, s2]);
  assert.equal(sorted[0].date, '2026-12-19');
});

test('dualDeckHelpers formats clocks, labels, and mixability cleanly', () => {
  assert.equal(formatClock(0), '0:00');
  assert.equal(formatClock(215.9), '3:35');
  assert.equal(formatClock(-5), '0:00');
  assert.equal(getSourceLabel('youtube'), 'YouTube');
  assert.equal(getSourceLabel('local_file'), 'Local File');
  assert.equal(isProgrammaticallyMixable(STARTER_DJ_TRACKS[0]), true);
  assert.equal(isProgrammaticallyMixable(null), false);
});
