// Mirrors public.gen_access_code(): 10 chars, no I/O/0/1. Each wrong join attempt counts toward the lockout.
const CODE = /^[A-HJ-NP-Z2-9]{10}$/;

export function parseAccessCode(input: string): string | null {
  const code = input.trim().toUpperCase();
  return CODE.test(code) ? code : null;
}
