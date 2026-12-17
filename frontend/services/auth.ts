import { AuthRetryableFetchError, type AuthError } from '@supabase/supabase-js';
import { supabase, recoverySupabase } from '@/lib/supabase';
import { friendlyAuthMessage } from '@/utils/authErrors';
import { effectiveKycStatus, type KycStatus } from '@/utils/kycStatus';
import { latestSubmission } from '@/services/kyc';

export type { KycStatus };

export interface User {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  ci_number: string | null;
  kyc_status: KycStatus | null; // null = not known yet or lookup failed
}

export interface SignUpData {
  email: string;
  password: string;
  full_name: string;
  phone: string;
}

/** Error with Spanish message safe to show; `code` is the supabase auth code (or 'network'). */
export class AuthServiceError extends Error {
  code?: string;
  constructor(code?: string) {
    super(friendlyAuthMessage(code));
    this.code = code;
  }
}

function fail(error: AuthError): never {
  throw new AuthServiceError(error instanceof AuthRetryableFetchError ? 'network' : error.code);
}

export const authService = {
  async signUp({ email, password, full_name, phone }: SignUpData): Promise<void> {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name, phone } },
    });
    if (error) fail(error);
    // Already-registered confirmed email: supabase returns no error, no email and empty identities.
    if (data.user?.identities?.length === 0) throw new AuthServiceError('user_already_exists');
  },

  async verifySignupOtp(email: string, token: string): Promise<void> {
    const { error } = await supabase.auth.verifyOtp({ email, token, type: 'signup' });
    if (error) fail(error);
  },

  async resendSignupOtp(email: string): Promise<void> {
    const { error } = await supabase.auth.resend({ email, type: 'signup' });
    if (error) fail(error);
  },

  async signIn(email: string, password: string): Promise<void> {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) fail(error);
  },

  /** Never reveals whether the email exists: client errors (4xx, e.g. cooldown) are swallowed. */
  async requestPasswordReset(email: string): Promise<void> {
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    if (error && (error instanceof AuthRetryableFetchError || !error.status || error.status >= 500)) fail(error);
  },

  /** Runs on the isolated recovery client: the main client never gets this session. */
  async verifyRecoveryOtp(email: string, token: string): Promise<void> {
    const { error } = await recoverySupabase.auth.verifyOtp({ email, token, type: 'recovery' });
    if (error) fail(error);
  },

  /** Throws only if the password was NOT changed. `signedIn: false` means changed but auto login failed. */
  async updatePassword(email: string, password: string): Promise<{ signedIn: boolean }> {
    const { error } = await recoverySupabase.auth.updateUser({ password });
    if (error) fail(error);
    await recoverySupabase.auth.signOut({ scope: 'local' }).catch(() => {});
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    return { signedIn: !signInError };
  },

  /** kyc_status is derived (verified profile, else latest submission); a failed submission lookup yields null, never a guess. */
  async getProfile(userId: string): Promise<Pick<User, 'full_name' | 'phone' | 'ci_number' | 'kyc_status'>> {
    const [{ data, error }, submission] = await Promise.all([
      supabase.from('profiles').select('full_name, phone, ci_number, kyc_status').eq('id', userId).single(),
      latestSubmission(userId).then(s => s?.status ?? null, () => undefined),
    ]);
    if (error) throw error;
    return { ...data, kyc_status: effectiveKycStatus(data.kyc_status, submission) };
  },

  /** Local scope drops the session before any request, so logout works offline. Errors are ignored on purpose. */
  async signOut(): Promise<void> {
    await supabase.auth.signOut({ scope: 'local' });
  },
};
