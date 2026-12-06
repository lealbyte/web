import { AuthCard } from "@/components/AuthCard";
import { SignUpForm } from "@/components/SignUpForm";

interface CadastroPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function CadastroPage({ searchParams }: CadastroPageProps) {
  const params = await searchParams;

  return (
    <AuthCard
      title="Criar conta no BabyCare"
      subtitle="Cada pai, mãe, babá ou responsável utiliza sua própria conta. Uma única conta pode participar de várias famílias."
    >
      <SignUpForm nextPath={params.next} />
    </AuthCard>
  );
}
