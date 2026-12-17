import React from 'react';
import { Layers, HardDrive, Disc3 } from 'lucide-react';

export type TrackStatusKind = '5_stem' | 'daw_master' | 'local';

export interface TrackStatusInput {
  title?: string;
  artist?: string;
  filePath?: string;
  fileName?: string;
  source?: string;
  format?: string;
  genre?: string;
  subfolder?: string;
  notes?: string;
  hasSavedStems?: boolean;
  isStemVaultEntry?: boolean;
  isDawMaster?: boolean;
  isLocalFile?: boolean;
  youtubeId?: string;
  streamUrl?: string;
}

/**
 * Resolves compact booth-legible status pills for any track row so hosts can
 * immediately distinguish raw local files, saved 5-stem reductions, and
 * re-imported External DAW masters under dim lighting.
 */
export function resolveTrackStatuses(input: TrackStatusInput): TrackStatusKind[] {
  const pills: TrackStatusKind[] = [];
  const haystack = [
    input.title || '',
    input.filePath || '',
    input.fileName || '',
    input.subfolder || '',
    input.genre || '',
    input.notes || '',
  ]
    .join(' ')
    .toLowerCase();

  const isFiveStem =
    Boolean(input.hasSavedStems) ||
    Boolean(input.isStemVaultEntry) ||
    /\b(5-stem|5 stem|stem-pack|stem reduction|htdemucs|stems?)\b/i.test(haystack);

  const isDawMaster =
    Boolean(input.isDawMaster) ||
    /\b(externaldaw|daw[-_\s]?master|showdrive[-_\s]?master|sunday[-_\s]?session|studio[-_\s]?master|return\.wav)\b/i.test(
      haystack
    );

  const isStreamingOnly =
    input.source === 'youtube' ||
    input.source === 'spotify' ||
    input.source === 'apple_music' ||
    input.source === 'amazon_music' ||
    input.source === 'soundcloud' ||
    (Boolean(input.youtubeId) && !input.filePath && !input.fileName && !input.isLocalFile);

  const isLocal =
    Boolean(input.isLocalFile) ||
    (!isStreamingOnly &&
      (input.source === 'local_file' ||
        input.source === 'local' ||
        input.source === 'media_vault' ||
        input.source === 'music_folder' ||
        Boolean(input.filePath) ||
        Boolean(input.fileName)));

  if (isFiveStem) pills.push('5_stem');
  if (isDawMaster) pills.push('daw_master');
  if (isLocal && !isDawMaster) pills.push('local');

  return pills;
}

const PILL_META: Record<
  TrackStatusKind,
  {
    label: string;
    title: string;
    className: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  '5_stem': {
    label: '5-STEM',
    title: 'Saved 5-Stem AI reduction available on this device',
    className: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/55',
    Icon: Layers,
  },
  daw_master: {
    label: 'DAW MASTER',
    title: 'Re-imported External DAW or Sunday Recording master mix',
    className: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/55',
    Icon: Disc3,
  },
  local: {
    label: 'LOCAL',
    title: 'Local audio/video file from your drive or indexed booth folder',
    className: 'bg-amber-500/15 text-amber-200 border-amber-400/45',
    Icon: HardDrive,
  },
};

interface TrackStatusPillsProps extends TrackStatusInput {
  className?: string;
  onClickFiveStem?: () => void;
  stemPackId?: string;
}

export const TrackStatusPills: React.FC<TrackStatusPillsProps> = ({
  className = '',
  onClickFiveStem,
  stemPackId,
  ...trackInput
}) => {
  const kinds = resolveTrackStatuses(trackInput);
  if (kinds.length === 0) return null;

  return (
    <span className={`inline-flex items-center gap-1 shrink-0 ${className}`}>
      {kinds.map((kind) => {
        const meta = PILL_META[kind];
        const Icon = meta.Icon;
        const label = kind === '5_stem' && stemPackId ? `5-STEM` : meta.label;
        const tooltip =
          kind === '5_stem' && stemPackId
            ? `Saved 5-Stem Pack ${stemPackId} linked to this track — click to open Saved Stems`
            : meta.title;

        if (kind === '5_stem' && onClickFiveStem) {
          return (
            <button
              key={kind}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClickFiveStem();
              }}
              title={tooltip}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-black tracking-wider uppercase whitespace-nowrap leading-none cursor-pointer hover:brightness-125 transition ${meta.className}`}
            >
              <Icon className="w-2.5 h-2.5 shrink-0" />
              <span>{label}</span>
            </button>
          );
        }

        return (
          <span
            key={kind}
            title={tooltip}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-black tracking-wider uppercase whitespace-nowrap leading-none ${meta.className}`}
          >
            <Icon className="w-2.5 h-2.5 shrink-0" />
            <span>{label}</span>
          </span>
        );
      })}
    </span>
  );
};
