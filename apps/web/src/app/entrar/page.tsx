import { AuthCard } from "@/components/AuthCard";
import { InstallAppBanner } from "@/components/InstallAppBanner";
import { LoginForm } from "@/components/LoginForm";

interface EntrarPageProps {
  searchParams: Promise<{ next?: string; erro?: string }>;
}

export default async function EntrarPage({ searchParams }: EntrarPageProps) {
  const params = await searchParams;
  const initialError =
    params.erro === "link_invalido"
      ? "O link de acesso expirou ou já foi utilizado. Solicite um novo link ou entre com e-mail e senha."
      : undefined;

  return (
    <AuthCard
      title="Entrar no BabyCare"
      subtitle="Acesse com sua conta individual para acompanhar ou registrar a rotina das famílias autorizadas."
      afterCard={<InstallAppBanner variant="login" />}
    >
      <LoginForm nextPath={params.next} initialError={initialError} />
    </AuthCard>
  );
}
