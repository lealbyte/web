/**
 * Garante que redirecionamentos pós-login (`?next=...`) aceitem apenas caminhos internos seguros,
 * evitando ataques de Open Redirect.
 */
export function getSafeInternalRedirect(
  candidate: string | null | undefined,
  fallback = "/app",
): string {
  if (!candidate) {
    return fallback;
  }
  const trimmed = candidate.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  return trimmed;
}
