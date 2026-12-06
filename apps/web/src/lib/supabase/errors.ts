/**
 * Traduz mensagens técnicas do Supabase/PostgreSQL para português claro e útil.
 */
export function translateAuthError(message: string): string {
  const normalized = message.toLowerCase();

  if (normalized.includes("invalid login credentials")) {
    return "E-mail ou senha incorretos. Verifique seus dados e tente novamente.";
  }
  if (normalized.includes("email not confirmed")) {
    return "Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada (ou spam) e clique no link de confirmação.";
  }
  if (normalized.includes("user already registered")) {
    return "Já existe uma conta cadastrada com este e-mail. Tente entrar ou recuperar sua senha.";
  }
  if (normalized.includes("password should be at least")) {
    return "A senha precisa ter pelo menos 8 caracteres.";
  }
  if (normalized.includes("rate limit") || normalized.includes("too many requests")) {
    return "Muitas tentativas em pouco tempo. Aguarde alguns instantes e tente novamente.";
  }
  if (normalized.includes("row-level security") || normalized.includes("42501")) {
    return "Você não tem permissão para realizar esta operação nesta família.";
  }

  return message || "Não foi possível concluir a operação. Tente novamente.";
}
