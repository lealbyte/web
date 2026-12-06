import { AuthCard } from "@/components/AuthCard";
import { ResetPasswordForm } from "@/components/ResetPasswordForm";

export default function RedefinirSenhaPage() {
  return (
    <AuthCard
      title="Definir nova senha"
      subtitle="Escolha uma nova senha com pelo menos 8 caracteres para sua conta."
    >
      <ResetPasswordForm />
    </AuthCard>
  );
}
