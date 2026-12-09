/** Traduz as mensagens mais comuns do Supabase Auth. */
export function authError(msg?: string): string {
  const m = (msg ?? "").toLowerCase();
  if (m.includes("invalid login credentials")) return "E-mail ou senha incorretos.";
  if (m.includes("email not confirmed")) return "Confirme seu e-mail pelo link que enviamos antes de entrar.";
  if (m.includes("user already registered") || m.includes("already been registered")) return "Já existe uma conta com este e-mail. Entre ou recupere a senha.";
  if (m.includes("password should be") || m.includes("weak password")) return "Senha fraca: use pelo menos 8 caracteres, com letras e números.";
  if (m.includes("rate limit") || m.includes("too many")) return "Muitas tentativas. Aguarde alguns minutos e tente de novo.";
  if (m.includes("provider is not enabled") || m.includes("unsupported provider")) return "Este tipo de login ainda não foi ativado. Use e-mail e senha por enquanto.";
  if (m.includes("same password")) return "A nova senha precisa ser diferente da atual.";
  if (m.includes("network") || m.includes("fetch")) return "Sem conexão com o servidor. Verifique sua internet.";
  return "Não foi possível concluir agora. Tente novamente.";
}
