export const MIN_VENUE_SHARE_PERCENT = 0;
export const MAX_VENUE_SHARE_PERCENT = 35;
export const DEFAULT_VENUE_SHARE_PERCENT = 15;

export interface RecordingSplitInput {
  baseSubtotalCents: number;
  venueSharePercent?: number;
  depositPercent?: number;
  platformFeePercent?: number;
  stripeFeePercent?: number;
  stripeFeeFixedCents?: number;
}

export interface RecordingSplitResult {
  baseSubtotalCents: number;
  venueSharePercentApplied: number;
  venueLocationFeeCents: number;
  preStripeSubtotalCents: number;
  platformFeeCents: number;
  hostEngineeringFeeCents: number;
  depositPoolCents: number;
  venueDepositShareCents: number;
  hostDepositShareCents: number;
  estimatedStripeFeeCents: number;
  totalChargeCents: number;
}

export function clampVenueSharePercent(raw?: number | null): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return DEFAULT_VENUE_SHARE_PERCENT;
  }
  return Math.max(MIN_VENUE_SHARE_PERCENT, Math.min(MAX_VENUE_SHARE_PERCENT, Math.round(raw)));
}

/**
 * Pure integer-cent calculation for ShowDrive recording session splits,
 * including the optional Venue / House Location Share (0%–35%).
 */
export function calculateRecordingSplit(input: RecordingSplitInput): RecordingSplitResult {
  const baseSubtotalCents = Math.max(0, Math.round(input.baseSubtotalCents));
  const venueSharePercentApplied = clampVenueSharePercent(input.venueSharePercent);
  const depositPercent = Math.max(0, Math.min(100, Math.round(input.depositPercent ?? 50)));
  const platformFeePercent = Math.max(0, Math.min(50, input.platformFeePercent ?? 10));
  const stripeFeePercent = Math.max(0, Math.min(10, input.stripeFeePercent ?? 2.9));
  const stripeFeeFixedCents = Math.max(0, Math.round(input.stripeFeeFixedCents ?? 30));

  const venueLocationFeeCents =
    venueSharePercentApplied > 0
      ? Math.round((baseSubtotalCents * venueSharePercentApplied) / 100)
      : 0;

  const preStripeSubtotalCents = baseSubtotalCents + venueLocationFeeCents;
  const platformFeeCents = Math.round((baseSubtotalCents * platformFeePercent) / 100);
  const hostEngineeringFeeCents = Math.max(0, baseSubtotalCents - platformFeeCents);

  const combinedStakeCents = hostEngineeringFeeCents + venueLocationFeeCents;
  const depositPoolCents = Math.round((combinedStakeCents * depositPercent) / 100);
  const venueDepositShareCents =
    venueLocationFeeCents > 0 && combinedStakeCents > 0
      ? Math.min(
          venueLocationFeeCents,
          Math.round((depositPoolCents * venueLocationFeeCents) / combinedStakeCents)
        )
      : 0;
  const hostDepositShareCents = Math.max(0, depositPoolCents - venueDepositShareCents);

  const estimatedStripeFeeCents =
    preStripeSubtotalCents > 0
      ? Math.round((preStripeSubtotalCents * stripeFeePercent) / 100) + stripeFeeFixedCents
      : 0;
  const totalChargeCents = preStripeSubtotalCents + estimatedStripeFeeCents;

  return {
    baseSubtotalCents,
    venueSharePercentApplied,
    venueLocationFeeCents,
    preStripeSubtotalCents,
    platformFeeCents,
    hostEngineeringFeeCents,
    depositPoolCents,
    venueDepositShareCents,
    hostDepositShareCents,
    estimatedStripeFeeCents,
    totalChargeCents,
  };
}
