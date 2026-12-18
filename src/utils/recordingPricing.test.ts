import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateRecordingSplit, clampVenueSharePercent } from './recordingPricing';

test('clamps venue location share percent between 0 and 35 with default 15', () => {
  assert.equal(clampVenueSharePercent(undefined), 15);
  assert.equal(clampVenueSharePercent(-10), 0);
  assert.equal(clampVenueSharePercent(50), 35);
  assert.equal(clampVenueSharePercent(18.4), 18);
});

test('computes exact integer-cent splits with 15% venue location share', () => {
  const split = calculateRecordingSplit({
    baseSubtotalCents: 10000, // $100.00
    venueSharePercent: 15,
    depositPercent: 50,
    platformFeePercent: 10,
  });

  assert.equal(split.venueSharePercentApplied, 15);
  assert.equal(split.venueLocationFeeCents, 1500); // $15.00 house share
  assert.equal(split.preStripeSubtotalCents, 11500); // $115.00
  assert.equal(split.platformFeeCents, 1000); // $10.00
  assert.equal(split.hostEngineeringFeeCents, 9000); // $90.00
  assert.equal(split.venueDepositShareCents + split.hostDepositShareCents, split.depositPoolCents);
  assert.equal(split.totalChargeCents, split.preStripeSubtotalCents + split.estimatedStripeFeeCents);
});

test('supports 0% venue share cleanly with zero venue payout', () => {
  const split = calculateRecordingSplit({
    baseSubtotalCents: 6000,
    venueSharePercent: 0,
  });

  assert.equal(split.venueLocationFeeCents, 0);
  assert.equal(split.venueDepositShareCents, 0);
  assert.equal(split.preStripeSubtotalCents, 6000);
});

test('handles zero subtotal without adding fixed Stripe fee', () => {
  const split = calculateRecordingSplit({ baseSubtotalCents: 0, venueSharePercent: 15 });
  assert.equal(split.estimatedStripeFeeCents, 0);
  assert.equal(split.totalChargeCents, 0);
});
