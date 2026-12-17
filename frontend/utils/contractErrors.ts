// Never surface raw database text: only these fixed Spanish messages reach the UI.
const MESSAGES: Record<string, string> = {
  invalid_code: 'El código no es válido o el producto ya no está disponible.',
  too_many_attempts: 'Demasiados intentos fallidos. Espera 15 minutos e inténtalo de nuevo.',
  '53400': 'Alcanzaste el máximo de 20 contratos activos. Finaliza alguno para publicar otro.',
  '22023': 'Los datos del producto no son válidos. Revisa el formulario.',
  '23514': 'Los datos del producto no son válidos. Revisa el formulario.',
  P0002: 'El contrato no existe o no tienes acceso a él.',
  network: 'Sin conexión. Revisa tu internet e inténtalo de nuevo.',
};

export function friendlyContractMessage(code: string | undefined): string {
  return (code && MESSAGES[code]) || 'Ocurrió un error. Inténtalo de nuevo.';
}
