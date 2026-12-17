export type KycStatus = 'not_submitted' | 'pending' | 'verified' | 'rejected';
export type SubmissionStatus = 'pending' | 'approved' | 'rejected';

/**
 * No trigger updates profiles.kyc_status on insert, so the latest submission is the source of truth until a reviewer verifies.
 * profile null = status not known; latest undefined = lookup failed (null = no submissions). Unknown gives null, never a guess.
 */
export function effectiveKycStatus(profile: KycStatus | null, latest: SubmissionStatus | null | undefined): KycStatus | null {
  if (profile === 'verified') return 'verified';
  if (profile === null || latest === undefined) return null;
  if (!latest) return 'not_submitted';
  return latest === 'approved' ? 'verified' : latest;
}
