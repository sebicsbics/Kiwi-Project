const MESSAGES: Record<string, string> = {
  invalid_credentials: 'Email o contraseña incorrectos.',
  email_not_confirmed: 'Debes confirmar tu email antes de iniciar sesión.',
  otp_expired: 'El código es incorrecto o ya venció.',
  over_email_send_rate_limit: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
  over_request_rate_limit: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
  weak_password: 'La contraseña es muy débil. Usa al menos 8 caracteres.',
  same_password: 'La nueva contraseña debe ser distinta a la anterior.',
  user_already_exists: 'Este email ya está registrado. Inicia sesión.',
  email_address_invalid: 'El email no es válido.',
  network: 'Sin conexión. Revisa tu internet e inténtalo de nuevo.',
};

export function friendlyAuthMessage(code: string | undefined): string {
  return (code && MESSAGES[code]) || 'Ocurrió un error. Inténtalo de nuevo.';
}
