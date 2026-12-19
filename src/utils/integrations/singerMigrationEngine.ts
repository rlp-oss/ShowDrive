import {
  SingerProfile,
  SingerPerformance,
  SingerBadge,
  ParsedSingerMigrationRecord,
  MigrationSoftwarePreset,
  SingerMigrationSummary,
} from '../../types';

// Pre-defined badge templates for imported singers
const MIGRATION_BADGES: Record<string, SingerBadge> = {
  first_mic: { id: 'first_mic', name: 'First Mic', icon: '🎤', tier: 'bronze', description: 'Performed your first karaoke track' },
  crowd_fav: { id: 'crowd_fav', name: 'Crowd Magnet', icon: '👏', tier: 'silver', description: 'Accumulated 10+ crowd upvotes' },
  stage_vet: { id: 'stage_vet', name: 'Stage Veteran', icon: '⭐', tier: 'gold', description: 'Completed 5+ live performances' },
  headliner: { id: 'headliner', name: 'ShowDrive Royalty', icon: '👑', tier: 'platinum', description: '10+ performances & VIP crowd status' },
  venue_regular: { id: 'venue_regular', name: 'Venue Regular', icon: '📍', tier: 'silver', description: 'Regular performer with multi-venue history' },
  transferred_pro: { id: 'transferred_pro', name: 'Legacy Performer', icon: '🔄', tier: 'bronze', description: 'Profile & song history migrated from previous host system' },
};

const AVATAR_COLORS = [
  'from-fuchsia-600 to-amber-500',
  'from-cyan-500 to-blue-600',
  'from-emerald-500 to-teal-600',
  'from-violet-600 to-purple-600',
  'from-rose-500 to-pink-600',
  'from-amber-500 to-orange-600',
  'from-indigo-500 to-cyan-500',
];

/**
 * Normalizes singer ID from username
 */
export function generateSingerId(username: string): string {
  const clean = username.toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_').slice(0, 32);
  return `singer_migrated_${clean || 'guest'}`;
}

/**
 * Generates an easy-to-read, memorable unique 6-character activation code
 * e.g., "CP-8492" or "CP-7215"
 */
export function generateActivationCode(username: string, seed: number = 0): string {
  let hash = 0;
  for (let i = 0; i < username.length; i++) {
    hash = (hash * 31 + username.charCodeAt(i) + seed * 17) % 9000;
  }
  const digits = (1000 + Math.abs(hash)).toString().slice(0, 4);
  return `CP-${digits}`;
}

/**
 * Normalizes key shifts (e.g. "+2", "-1", "Key +2", "2 semitones", etc.)
 */
export function normalizeKeyShift(val: any): number {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') return Math.max(-6, Math.min(6, Math.round(val)));
  const str = String(val).trim().replace(/key/i, '').replace(/semi/i, '').replace(/tone/i, '').trim();
  const parsed = parseInt(str, 10);
  if (isNaN(parsed)) return 0;
  return Math.max(-6, Math.min(6, parsed));
}

/**
 * Parses dates or timestamps, falling back to a recent past timestamp
 */
export function normalizePerformedAt(dateVal: any, offsetIndex: number = 0): number {
  if (!dateVal) {
    // Stagger dates in the past (e.g., 2 to 30 days ago)
    return Date.now() - (offsetIndex + 1) * 86400000 * 2;
  }
  if (typeof dateVal === 'number' && dateVal > 946684800000) {
    // Valid timestamp (after year 2000)
    return dateVal;
  }
  const parsed = Date.parse(String(dateVal));
  if (!isNaN(parsed) && parsed > 946684800000) {
    return parsed;
  }
  return Date.now() - (offsetIndex + 1) * 86400000 * 3;
}

/**
 * Splits CSV / TSV lines respecting quoted values
 */
export function parseDelimitedLines(text: string, delimiter?: string): string[][] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];

  // Auto-detect delimiter if not explicitly provided
  let delim = delimiter;
  if (!delim) {
    const firstLine = lines[0];
    if (firstLine.includes('\t')) delim = '\t';
    else if (firstLine.includes(';') && (firstLine.match(/;/g)?.length || 0) > (firstLine.match(/,/g)?.length || 0)) delim = ';';
    else delim = ',';
  }

  const rows: string[][] = [];

  for (const line of lines) {
    const row: string[] = [];
    let insideQuotes = false;
    let currentCell = '';

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (insideQuotes && line[i + 1] === '"') {
          currentCell += '"';
          i++;
        } else {
          insideQuotes = !insideQuotes;
        }
      } else if (char === delim && !insideQuotes) {
        row.push(currentCell.trim());
        currentCell = '';
      } else {
        currentCell += char;
      }
    }
    row.push(currentCell.trim());
    rows.push(row);
  }

  return rows;
}

/**
 * Smart detection of column headers
 */
export function detectColumnIndices(headers: string[]): {
  singerIdx: number;
  titleIdx: number;
  artistIdx: number;
  locationIdx: number;
  keyIdx: number;
  dateIdx: number;
  notesIdx: number;
  contactIdx: number;
  genreIdx: number;
} {
  const norm = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));

  const findIdx = (patterns: string[]): number => {
    return norm.findIndex((h) => patterns.some((p) => h === p || h.includes(p)));
  };

  const singerIdx = findIdx(['singer', 'customer', 'performer', 'username', 'user', 'patron', 'client', 'name']);
  // For title, avoid matching the same index as singer if name was used
  let titleIdx = norm.findIndex((h, idx) => idx !== singerIdx && ['songtitle', 'title', 'song', 'track', 'trackname'].some((p) => h.includes(p)));
  if (titleIdx === -1 && norm.length >= 2) {
    titleIdx = singerIdx === 0 ? 1 : 0;
  }

  const artistIdx = findIdx(['artist', 'band', 'composer', 'originalartist']);
  const locationIdx = findIdx(['location', 'venue', 'venuename', 'bar', 'pub', 'club', 'branch', 'city']);
  const keyIdx = findIdx(['key', 'keyshift', 'pitch', 'transposition', 'semi']);
  const dateIdx = findIdx(['date', 'datetime', 'time', 'performedat', 'timestamp', 'createdat']);
  const notesIdx = findIdx(['notes', 'comments', 'remarks', 'cue']);
  const contactIdx = findIdx(['phone', 'email', 'contact', 'mobile']);
  const genreIdx = findIdx(['genre', 'category', 'style', 'era']);

  return {
    singerIdx: singerIdx !== -1 ? singerIdx : 0,
    titleIdx: titleIdx !== -1 ? titleIdx : (norm.length > 1 ? 1 : 0),
    artistIdx,
    locationIdx,
    keyIdx,
    dateIdx,
    notesIdx,
    contactIdx,
    genreIdx,
  };
}

/**
 * Parses raw input text into structured records
 */
export function parseRawMigrationText(
  rawText: string,
  preset: MigrationSoftwarePreset = 'auto',
  defaultLocation: string = 'Default Venue'
): ParsedSingerMigrationRecord[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  // Check if JSON
  if (trimmed.startsWith('[') || (trimmed.startsWith('{') && trimmed.includes('"'))) {
    try {
      const parsed = JSON.parse(trimmed);
      const items = Array.isArray(parsed) ? parsed : Object.values(parsed);
      const records: ParsedSingerMigrationRecord[] = [];

      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        const singerName = item.singer || item.singerName || item.customer || item.username || item.name;
        const songTitle = item.songTitle || item.title || item.song || item.track;
        if (!singerName || !songTitle) continue;

        records.push({
          singerName: String(singerName).trim(),
          songTitle: String(songTitle).trim(),
          artist: item.artist ? String(item.artist).trim() : undefined,
          location: item.location || item.venue || item.venueName || defaultLocation,
          keyShift: normalizeKeyShift(item.keyShift ?? item.key ?? item.pitch),
          performedAt: normalizePerformedAt(item.performedAt ?? item.date ?? item.timestamp, records.length),
          notes: item.notes || item.comments || undefined,
          contact: item.contact || item.phone || item.email || undefined,
          genre: item.genre || undefined,
          rating: item.rating ? Number(item.rating) : undefined,
        });
      }
      if (records.length > 0) return records;
    } catch {
      // Fall through to delimited text parsing
    }
  }

  // Parse CSV / TSV / Delimited
  const rows = parseDelimitedLines(trimmed);
  if (rows.length === 0) return [];

  let startIndex = 0;
  let headers = rows[0];

  // Detect if first row is a header
  const firstRowJoined = headers.join(' ').toLowerCase();
  const hasHeaderKeywords = ['singer', 'song', 'title', 'artist', 'venue', 'location', 'key', 'date', 'customer'].some((kw) =>
    firstRowJoined.includes(kw)
  );

  let mapping = detectColumnIndices(headers);

  // Apply preset-specific adjustments
  if (preset === 'compuhost') {
    // Compuhost standard export: Singer, Title, Artist, Key, Date, Location
    if (!hasHeaderKeywords) {
      mapping = {
        singerIdx: 0,
        titleIdx: 1,
        artistIdx: 2,
        keyIdx: 3,
        dateIdx: 4,
        locationIdx: 5,
        notesIdx: -1,
        contactIdx: -1,
        genreIdx: -1,
      };
    }
  } else if (preset === 'karafun') {
    // KaraFun standard export: Singer, Song, Artist, Date, Venue
    if (!hasHeaderKeywords) {
      mapping = {
        singerIdx: 0,
        titleIdx: 1,
        artistIdx: 2,
        dateIdx: 3,
        locationIdx: 4,
        keyIdx: -1,
        notesIdx: -1,
        contactIdx: -1,
        genreIdx: -1,
      };
    }
  } else if (preset === 'songbookdb') {
    // SongbookDB: Username, Song, Artist, Venue, Date, Key
    if (!hasHeaderKeywords) {
      mapping = {
        singerIdx: 0,
        titleIdx: 1,
        artistIdx: 2,
        locationIdx: 3,
        dateIdx: 4,
        keyIdx: 5,
        notesIdx: -1,
        contactIdx: -1,
        genreIdx: -1,
      };
    }
  } else if (preset === 'openkj') {
    // OpenKJ: Singer, SongTitle, Artist, KeyChange, Venue, Timestamp
    if (!hasHeaderKeywords) {
      mapping = {
        singerIdx: 0,
        titleIdx: 1,
        artistIdx: 2,
        keyIdx: 3,
        locationIdx: 4,
        dateIdx: 5,
        notesIdx: -1,
        contactIdx: -1,
        genreIdx: -1,
      };
    }
  }

  if (hasHeaderKeywords) {
    startIndex = 1;
  }

  const results: ParsedSingerMigrationRecord[] = [];

  for (let r = startIndex; r < rows.length; r++) {
    const row = rows[r];
    if (row.length < 2) continue;

    const singerName = row[mapping.singerIdx]?.trim();
    const songTitle = row[mapping.titleIdx]?.trim();

    if (!singerName || !songTitle) continue;

    // Check if artist is embedded in title (e.g., "Queen - Bohemian Rhapsody")
    let finalTitle = songTitle;
    let finalArtist = mapping.artistIdx >= 0 && row[mapping.artistIdx] ? row[mapping.artistIdx].trim() : '';

    if (!finalArtist && songTitle.includes(' - ')) {
      const parts = songTitle.split(/\s+-\s+/);
      if (parts.length >= 2) {
        finalArtist = parts[0].trim();
        finalTitle = parts.slice(1).join(' - ').trim();
      }
    }

    const location = (mapping.locationIdx >= 0 && row[mapping.locationIdx]?.trim()) || defaultLocation;
    const keyShift = mapping.keyIdx >= 0 ? normalizeKeyShift(row[mapping.keyIdx]) : 0;
    const performedAt = mapping.dateIdx >= 0 ? normalizePerformedAt(row[mapping.dateIdx], results.length) : Date.now() - results.length * 86400000 * 2;
    const notes = mapping.notesIdx >= 0 && row[mapping.notesIdx] ? row[mapping.notesIdx].trim() : undefined;
    const contact = mapping.contactIdx >= 0 && row[mapping.contactIdx] ? row[mapping.contactIdx].trim() : undefined;
    const genre = mapping.genreIdx >= 0 && row[mapping.genreIdx] ? row[mapping.genreIdx].trim() : undefined;

    results.push({
      singerName,
      songTitle: finalTitle,
      artist: finalArtist || undefined,
      location,
      keyShift,
      performedAt,
      notes,
      contact,
      genre,
    });
  }

  return results;
}

/**
 * Builds singer profiles from parsed records, merging with existing profiles according to strategy
 */
export function buildSingerProfilesFromMigration(
  records: ParsedSingerMigrationRecord[],
  defaultLocation: string = 'Default Venue',
  mergeStrategy: 'merge' | 'replace' | 'skip_existing' = 'merge',
  preset: MigrationSoftwarePreset = 'auto',
  existingProfiles: Record<string, SingerProfile> = {}
): { updatedProfiles: Record<string, SingerProfile>; summary: SingerMigrationSummary } {
  const result: Record<string, SingerProfile> = { ...existingProfiles };
  const grouped = new Map<string, ParsedSingerMigrationRecord[]>();

  for (const rec of records) {
    const key = rec.singerName.trim().toLowerCase();
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(rec);
  }

  const uniqueLocationsSet = new Set<string>();
  const singersListSummary: SingerMigrationSummary['singersList'] = [];

  let avatarIndex = 0;

  for (const [lowerName, singerRecords] of grouped.entries()) {
    const displayName = singerRecords[0].singerName.trim();
    const singerId = generateSingerId(displayName);
    const existing = existingProfiles[singerId] || Object.values(existingProfiles).find((p) => p.username.toLowerCase() === lowerName);

    if (existing && mergeStrategy === 'skip_existing') {
      continue;
    }

    // Determine primary location from most frequent venue
    const locationCounts = new Map<string, number>();
    for (const r of singerRecords) {
      const loc = r.location?.trim() || defaultLocation;
      uniqueLocationsSet.add(loc);
      locationCounts.set(loc, (locationCounts.get(loc) || 0) + 1);
    }

    let topLocation = defaultLocation;
    let maxLocCount = 0;
    for (const [loc, count] of locationCounts.entries()) {
      if (count > maxLocCount) {
        maxLocCount = count;
        topLocation = loc;
      }
    }

    // Convert records to performances
    const newPerformances: SingerPerformance[] = singerRecords.map((r, idx) => ({
      id: `perf_migrated_${Date.now()}_${idx}_${Math.floor(Math.random() * 1000)}`,
      songTitle: r.songTitle,
      artist: r.artist || 'Classic Karaoke Track',
      keyShift: r.keyShift || 0,
      performedAt: r.performedAt || Date.now() - (idx + 1) * 86400000,
      upvotes: Math.floor(Math.random() * 10) + 4,
      genre: r.genre || 'Karaoke Anthem',
      location: r.location?.trim() || topLocation,
      notes: r.notes,
    }));

    // If merging with existing, combine performances
    let finalPerformances: SingerPerformance[] = newPerformances;
    let finalVisits = Math.max(singerRecords.length, 1);
    let finalBadges: SingerBadge[] = [MIGRATION_BADGES.transferred_pro];
    let allVenues = Array.from(locationCounts.keys());

    if (existing && mergeStrategy === 'merge') {
      finalPerformances = [...existing.performances, ...newPerformances];
      finalVisits = existing.visitsCount + Math.max(singerRecords.length, 1);
      finalBadges = [...existing.badges];
      if (!finalBadges.some((b) => b.id === 'transferred_pro')) {
        finalBadges.push(MIGRATION_BADGES.transferred_pro);
      }
      allVenues = Array.from(new Set([...(existing.venueHistory || [existing.location || '']), ...allVenues])).filter(Boolean);
    }

    // Dynamically assign badges based on milestones
    if (finalPerformances.length >= 1 && !finalBadges.some((b) => b.id === 'first_mic')) {
      finalBadges.push(MIGRATION_BADGES.first_mic);
    }
    if (finalPerformances.length >= 3 && !finalBadges.some((b) => b.id === 'crowd_fav')) {
      finalBadges.push(MIGRATION_BADGES.crowd_fav);
    }
    if (finalPerformances.length >= 5 && !finalBadges.some((b) => b.id === 'stage_vet')) {
      finalBadges.push(MIGRATION_BADGES.stage_vet);
    }
    if (finalPerformances.length >= 10 && !finalBadges.some((b) => b.id === 'headliner')) {
      finalBadges.push(MIGRATION_BADGES.headliner);
    }
    if (allVenues.length > 1 && !finalBadges.some((b) => b.id === 'venue_regular')) {
      finalBadges.push(MIGRATION_BADGES.venue_regular);
    }

    const assignedColor = existing?.avatarColor || AVATAR_COLORS[avatarIndex % AVATAR_COLORS.length];
    const activationCode = existing?.activationCode || generateActivationCode(displayName, avatarIndex);
    const claimQrUrl = `https://showdrive.ca?claim=${activationCode}`;

    const profile: SingerProfile = {
      id: existing ? existing.id : singerId,
      username: displayName,
      visitsCount: finalVisits,
      followersCount: existing?.followersCount ?? Math.floor(Math.random() * 8) + 1,
      followers: existing?.followers ?? [],
      performances: finalPerformances,
      badges: finalBadges,
      avatarColor: assignedColor,
      location: topLocation,
      venueHistory: allVenues,
      notes: singerRecords.find((r) => r.notes)?.notes || existing?.notes,
      phone: singerRecords.find((r) => r.contact && /\d{3}/.test(r.contact))?.contact || existing?.phone,
      email: singerRecords.find((r) => r.contact && r.contact.includes('@'))?.contact || existing?.email,
      importedFrom: preset === 'auto' ? 'custom_csv' : preset,
      importedAt: Date.now(),
      activationCode,
      claimQrUrl,
      claimed: existing?.claimed ?? false,
      claimedAt: existing?.claimedAt,
      claimedByUserId: existing?.claimedByUserId,
    };

    result[profile.id] = profile;

    singersListSummary.push({
      username: displayName,
      location: topLocation,
      songCount: finalPerformances.length,
      sampleSongs: finalPerformances.slice(0, 3).map((p) => `${p.songTitle} (${p.artist})`),
      activationCode,
      claimQrUrl,
    });
  }

  const summary: SingerMigrationSummary = {
    totalRecords: records.length,
    uniqueSingers: singersListSummary.length,
    uniqueLocations: Array.from(uniqueLocationsSet),
    singersList: singersListSummary,
  };

  return { updatedProfiles: result, summary };
}

/**
 * Generates ready-to-download CSV of current customer singer profiles
 */
export function exportSingerProfilesToCSV(profiles: Record<string, SingerProfile>): string {
  const headers = ['Singer Name', 'Activation Code', 'Magic Claim URL', 'Primary Location', 'Song Title', 'Artist', 'Key Shift', 'Performed At', 'Venue History', 'Visits Count', 'Notes'];
  const rows: string[][] = [headers];

  for (const profile of Object.values(profiles)) {
    const code = profile.activationCode || generateActivationCode(profile.username);
    const claimUrl = profile.claimQrUrl || `https://showdrive.ca?claim=${code}`;

    if (profile.performances.length === 0) {
      rows.push([
        `"${profile.username.replace(/"/g, '""')}"`,
        `"${code}"`,
        `"${claimUrl}"`,
        `"${(profile.location || 'Default Venue').replace(/"/g, '""')}"`,
        '""',
        '""',
        '0',
        '""',
        `"${(profile.venueHistory || []).join('; ').replace(/"/g, '""')}"`,
        String(profile.visitsCount),
        `"${(profile.notes || '').replace(/"/g, '""')}"`,
      ]);
    } else {
      for (const p of profile.performances) {
        const dateStr = new Date(p.performedAt).toISOString().split('T')[0];
        rows.push([
          `"${profile.username.replace(/"/g, '""')}"`,
          `"${code}"`,
          `"${claimUrl}"`,
          `"${(p.location || profile.location || 'Default Venue').replace(/"/g, '""')}"`,
          `"${p.songTitle.replace(/"/g, '""')}"`,
          `"${p.artist.replace(/"/g, '""')}"`,
          String(p.keyShift),
          `"${dateStr}"`,
          `"${(profile.venueHistory || []).join('; ').replace(/"/g, '""')}"`,
          String(profile.visitsCount),
          `"${(p.notes || profile.notes || '').replace(/"/g, '""')}"`,
        ]);
      }
    }
  }

  return rows.map((r) => r.join(',')).join('\n');
}

/**
 * Built-in Sample Datasets for instant 1-click test migration
 */
export const SAMPLE_MIGRATION_PRESETS: Record<
  'compuhost' | 'karafun' | 'songbookdb' | 'openkj',
  { title: string; filename: string; text: string }
> = {
  compuhost: {
    title: 'Compuhost CSV Template',
    filename: 'compuhost_template.csv',
    text: `Singer,Title,Artist,Key,Date,Location
Default Singer,Default Song Title,Default Artist,0,2026-01-01,Default Venue`,
  },
  karafun: {
    title: 'KaraFun CSV Template',
    filename: 'karafun_template.csv',
    text: `Singer,Song,Artist,Date,Venue
Default Singer,Default Song Title,Default Artist,2026-01-01,Default Venue`,
  },
  songbookdb: {
    title: 'SongbookDB TSV Template',
    filename: 'songbookdb_template.tsv',
    text: `Username\tSong\tArtist\tVenue\tDate\tKey
Default Singer\tDefault Song Title\tDefault Artist\tDefault Venue\t2026-01-01\t0`,
  },
  openkj: {
    title: 'OpenKJ CSV Template',
    filename: 'openkj_template.csv',
    text: `Singer,SongTitle,Artist,KeyChange,Venue,Timestamp
Default Singer,Default Song Title,Default Artist,0,Default Venue,1735689600000`,
  },
};
