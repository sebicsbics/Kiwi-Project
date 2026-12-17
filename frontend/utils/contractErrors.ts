// Never surface raw database text: only these fixed Spanish messages reach the UI.
const MESSAGES: Record<string, string> = {
  invalid_code: 'El código no es válido o el producto ya no está disponible.',
  too_many_attempts: 'Demasiados intentos fallidos. Espera 15 minutos e inténtalo de nuevo.',
  '53400': 'Alcanzaste el máximo de 20 contratos activos. Finaliza alguno para publicar otro.',
  '22023': 'Los datos del producto no son válidos. Revisa el formulario.',
  '23514': 'Los datos del producto no son válidos. Revisa el formulario.',
  P0002: 'El contrato no existe o no tienes acceso a él.',
  illegal_transition: 'El estado del contrato cambió. Actualizamos la información.',
  forbidden: 'No tienes permiso para realizar esta acción.',
  '42501': 'No tienes permiso para realizar esta acción.',
  not_found: 'El contrato no existe o no tienes acceso a él.',
  simulator_disabled: 'El pago simulado no está disponible en este momento.',
  unauthorized: 'Tu sesión expiró. Inicia sesión de nuevo.',
  network: 'Sin conexión. Revisa tu internet e inténtalo de nuevo.',
};

export function friendlyContractMessage(code: string | undefined): string {
  return (code && MESSAGES[code]) || 'Ocurrió un error. Inténtalo de nuevo.';
}

/** Edge Function reply (HTTP status + JSON `error`) -> a code friendlyContractMessage knows; undefined = generic. */
export function codeFromFunctionResponse(status: number, error: string | undefined): string | undefined {
  if (status === 403) return error === 'simulator_disabled' ? error : 'forbidden';
  if (status === 409) return 'illegal_transition';
  if (status === 404) return 'not_found';
  if (status === 401) return 'unauthorized';
  return undefined;
}

// Replies that prove nothing happened, or that the server already decided the state.
const DECIDED = new Set(['unauthorized', 'forbidden', '42501', 'not_found', 'P0002', 'illegal_transition', 'simulator_disabled', 'reason']);

/** True when a failed action may still have been applied (network loss, 5xx, timeout): reload before offering a retry. */
export function outcomeUnknown(code: string | undefined): boolean {
  return !code || !DECIDED.has(code);
}
