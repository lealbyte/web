import { AuthCard } from "@/components/AuthCard";
import { ForgotPasswordForm } from "@/components/ForgotPasswordForm";

export default function RecuperarSenhaPage() {
  return (
    <AuthCard
      title="Recuperar senha"
      subtitle="Informe seu e-mail cadastrado para receber um link seguro de redefinição de senha."
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
