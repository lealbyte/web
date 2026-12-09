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
  if (normalized.includes("uq_one_active_sleep_per_baby") || normalized.includes("23505")) {
    return "Este bebê já possui um sono em andamento. Encerre o sono atual antes de iniciar outro.";
  }
  if (normalized.includes("chk_sleep_non_negative")) {
    return "O horário de término do sono não pode ser anterior ao horário de início.";
  }
  if (normalized.includes("concurrent_edit_conflict")) {
    const cleaned = message.replace(/^.*concurrent_edit_conflict:\s*/i, "").trim();
    return (
      cleaned ||
      "Este registro foi alterado por outro responsável enquanto você editava. Recarregue os dados mais recentes antes de salvar."
    );
  }
  if (normalized.includes("40001")) {
    return "Este registro foi alterado por outro responsável enquanto você editava. Recarregue os dados mais recentes antes de salvar.";
  }
  if (normalized.includes("não é permitido alterar família")) {
    return "Não é permitido alterar família, bebê, autor original ou data de criação de um registro existente.";
  }
  if (normalized.includes("row-level security") || normalized.includes("42501")) {
    return "Você não tem permissão para realizar esta operação nesta família.";
  }

  return message || "Não foi possível concluir a operação. Tente novamente.";
}
