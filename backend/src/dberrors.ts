/** Base injoignable ou connexion coupée (veille Neon, redémarrage) : situation passagère, pas une erreur de programme. */
export function isTransientDbError(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  if (!e) return false;
  const code = String(e.code ?? '');
  if (code.startsWith('08') || code === '57P01' || code === '57P03' || ['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EPIPE', 'ENOTFOUND'].includes(code)) return true;
  return /Connection terminated|timeout exceeded when trying to connect|terminating connection|Client has encountered a connection error/i.test(String(e.message ?? ''));
}
