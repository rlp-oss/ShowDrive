import {
  SingerBingoJackpotGameState,
  SingerBingoJackpotCell,
  SingerBingoJackpotWinner,
} from '../types';

export const INITIAL_SECRET_SONGS = [
  // B Column (Rock Anthems)
  { letter: 'B' as const, title: "Don't Stop Believin'", artist: 'Journey', genre: 'Classic Rock', era: '80s' },
  { letter: 'B' as const, title: 'Livin\' on a Prayer', artist: 'Bon Jovi', genre: 'Rock', era: '80s' },
  { letter: 'B' as const, title: 'Sweet Child O\' Mine', artist: 'Guns N\' Roses', genre: 'Hard Rock', era: '80s' },
  { letter: 'B' as const, title: 'I Love Rock \'n Roll', artist: 'Joan Jett & The Blackhearts', genre: 'Rock', era: '80s' },
  { letter: 'B' as const, title: 'Pour Some Sugar On Me', artist: 'Def Leppard', genre: 'Arena Rock', era: '80s' },

  // I Column (Crowd Singalongs)
  { letter: 'I' as const, title: 'Sweet Caroline', artist: 'Neil Diamond', genre: 'Singalong Pop', era: '60s' },
  { letter: 'I' as const, title: 'Bohemian Rhapsody', artist: 'Queen', genre: 'Classic Rock', era: '70s' },
  { letter: 'I' as const, title: 'Billie Jean', artist: 'Michael Jackson', genre: 'Pop', era: '80s' },
  { letter: 'I' as const, title: 'Dancing Queen', artist: 'ABBA', genre: 'Disco Pop', era: '70s' },
  { letter: 'I' as const, title: 'Stayin\' Alive', artist: 'Bee Gees', genre: 'Disco', era: '70s' },

  // N Column (Diva & Power Anthems - Center is Free Space)
  { letter: 'N' as const, title: 'I Wanna Dance with Somebody', artist: 'Whitney Houston', genre: 'Pop Dance', era: '80s' },
  { letter: 'N' as const, title: 'Girls Just Want to Have Fun', artist: 'Cyndi Lauper', genre: '80s Pop', era: '80s' },
  // Center: Free Space
  { letter: 'N' as const, title: 'Like a Prayer', artist: 'Madonna', genre: 'Pop', era: '80s' },
  { letter: 'N' as const, title: 'Total Eclipse of the Heart', artist: 'Bonnie Tyler', genre: 'Power Ballad', era: '80s' },

  // G Column (90s / 2000s Pop Punk & Indie)
  { letter: 'G' as const, title: 'Mr. Brightside', artist: 'The Killers', genre: 'Indie Rock', era: '2000s' },
  { letter: 'G' as const, title: 'Wonderwall', artist: 'Oasis', genre: 'Britpop', era: '90s' },
  { letter: 'G' as const, title: 'All the Small Things', artist: 'Blink-182', genre: 'Pop Punk', era: '90s' },
  { letter: 'G' as const, title: 'Since U Been Gone', artist: 'Kelly Clarkson', genre: 'Pop Rock', era: '2000s' },
  { letter: 'G' as const, title: 'Smells Like Teen Spirit', artist: 'Nirvana', genre: 'Grunge', era: '90s' },

  // O Column (Country & Story Anthems)
  { letter: 'O' as const, title: 'Before He Cheats', artist: 'Carrie Underwood', genre: 'Country Pop', era: '2000s' },
  { letter: 'O' as const, title: 'Friends in Low Places', artist: 'Garth Brooks', genre: 'Country', era: '90s' },
  { letter: 'O' as const, title: 'Man! I Feel Like a Woman!', artist: 'Shania Twain', genre: 'Country Pop', era: '90s' },
  { letter: 'O' as const, title: 'Tennessee Whiskey', artist: 'Chris Stapleton', genre: 'Country Blues', era: '2010s' },
  { letter: 'O' as const, title: 'Take Me Home, Country Roads', artist: 'John Denver', genre: 'Country Folk', era: '70s' },
];

/**
 * Builds the initial 5x5 Singer Bingo Jackpot monthly card with 5 secret songs already sung
 */
export function buildDefaultMonthlyGrid(): SingerBingoJackpotCell[] {
  const letters: Array<'S' | 'I' | 'N' | 'G' | 'O' | 'B'> = ['B', 'I', 'N', 'G', 'O'];
  const grid: SingerBingoJackpotCell[] = [];

  // Fresh monthly card starts with only the center Free Space blotted
  const preBlotted = new Map<string, { singer: string; timeOffsetDays: number }>();

  let secretTrackIndex = 0;

  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) {
      const letter = letters[col];
      const isCenter = row === 2 && col === 2;
      const cellId = `cell_m11_${row}_${col}`;

      if (isCenter) {
        grid.push({
          id: cellId,
          row,
          col,
          letter: 'N',
          title: '⭐ FREE JAM SPACE',
          artist: 'Singer Bingo Jackpot',
          genre: 'Wildcard',
          era: 'Monthly',
          isFreeSpace: true,
          isBlotted: true,
          blottedAt: Date.now(),
          blottedBySinger: 'House Free Space',
          blottedBySongTitle: 'FREE SPACE',
        });
      } else {
        const track = INITIAL_SECRET_SONGS[secretTrackIndex] || {
          letter,
          title: `Secret Track #${secretTrackIndex + 1}`,
          artist: 'Secret Singer',
          genre: 'Secret',
          era: 'Current',
        };
        secretTrackIndex++;

        const blotData = preBlotted.get(track.title);
        const isBlotted = Boolean(blotData);

        grid.push({
          id: cellId,
          row,
          col,
          letter: track.letter,
          title: track.title,
          artist: track.artist,
          genre: track.genre,
          era: track.era,
          isFreeSpace: false,
          isBlotted,
          blottedAt: isBlotted ? Date.now() - (blotData?.timeOffsetDays || 1) * 24 * 3600 * 1000 : undefined,
          blottedBySinger: blotData?.singer,
          blottedBySongTitle: blotData ? track.title : undefined,
        });
      }
    }
  }

  return grid;
}

export const INITIAL_JACKPOT_WINNERS: SingerBingoJackpotWinner[] = [];

export const DEFAULT_SINGER_BINGO_JACKPOT_STATE: SingerBingoJackpotGameState = {
  id: 'singer_bingo_jackpot_active',
  status: 'active',
  monthLabel: 'Monthly Jackpot',
  seasonNumber: 1,
  pool: {
    seedAmount: 0,
    nightlyContribution: 0,
    currentPoolAmount: 0,
    nightsAccumulated: 0,
    poolCurrency: '$',
    targetPattern: 'any_line',
  },
  grid: buildDefaultMonthlyGrid(),
  totalSecretSongs: 24,
  blottedCount: 1, // Center free space only
  recentBlots: [],
  lastWinner: null,
  history: [],
  lastUpdated: Date.now(),
};

/**
 * Check if the 5x5 card has achieved any winning pattern
 */
export function checkJackpotPattern(grid: SingerBingoJackpotCell[]): {
  hasJackpot: boolean;
  pattern?: 'line' | 'four_corners' | 'x_pattern' | 'blackout';
  winningCellIds: string[];
} {
  const getCell = (row: number, col: number) => grid.find((c) => c.row === row && c.col === col);

  // Check Blackout
  const allBlotted = grid.every((c) => c.isBlotted);
  if (allBlotted) {
    return { hasJackpot: true, pattern: 'blackout', winningCellIds: grid.map((c) => c.id) };
  }

  // Check Diagonals (X-pattern)
  const diag1 = [0, 1, 2, 3, 4].map((i) => getCell(i, i));
  const diag2 = [0, 1, 2, 3, 4].map((i) => getCell(i, 4 - i));
  const diag1Won = diag1.every((c) => c?.isBlotted);
  const diag2Won = diag2.every((c) => c?.isBlotted);

  if (diag1Won && diag2Won) {
    const ids = Array.from(new Set([...diag1, ...diag2].map((c) => c!.id)));
    return { hasJackpot: true, pattern: 'x_pattern', winningCellIds: ids };
  }

  // Check 4 Corners
  const corners = [getCell(0, 0), getCell(0, 4), getCell(4, 0), getCell(4, 4)];
  if (corners.every((c) => c?.isBlotted)) {
    return { hasJackpot: true, pattern: 'four_corners', winningCellIds: corners.map((c) => c!.id) };
  }

  // Check Rows
  for (let r = 0; r < 5; r++) {
    const rowCells = [0, 1, 2, 3, 4].map((c) => getCell(r, c));
    if (rowCells.every((cell) => cell?.isBlotted)) {
      return { hasJackpot: true, pattern: 'line', winningCellIds: rowCells.map((c) => c!.id) };
    }
  }

  // Check Cols
  for (let c = 0; c < 5; c++) {
    const colCells = [0, 1, 2, 3, 4].map((r) => getCell(r, c));
    if (colCells.every((cell) => cell?.isBlotted)) {
      return { hasJackpot: true, pattern: 'line', winningCellIds: colCells.map((cell) => cell!.id) };
    }
  }

  // Single diagonal line
  if (diag1Won) {
    return { hasJackpot: true, pattern: 'line', winningCellIds: diag1.map((c) => c!.id) };
  }
  if (diag2Won) {
    return { hasJackpot: true, pattern: 'line', winningCellIds: diag2.map((c) => c!.id) };
  }

  return { hasJackpot: false, winningCellIds: [] };
}
