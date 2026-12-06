import type { InvitationPreview } from "@babycare/types";
import { AuthCard } from "@/components/AuthCard";
import { AcceptInviteClient } from "@/components/AcceptInviteClient";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface ConvitePageProps {
  params: Promise<{ token: string }>;
}

export default async function ConvitePage({ params }: ConvitePageProps) {
  const { token } = await params;
  const supabase = await createServerSupabaseClient();

  const [previewResult, userResult] = await Promise.all([
    supabase.rpc("preview_family_invitation", { p_raw_token: token }),
    supabase.auth.getUser(),
  ]);

  const previewRow = Array.isArray(previewResult.data)
    ? (previewResult.data[0] as InvitationPreview | undefined)
    : undefined;

  return (
    <AuthCard
      title="Convite para família"
      subtitle="Revise os detalhes do convite abaixo antes de vincular sua conta."
    >
      <AcceptInviteClient
        token={token}
        preview={previewRow ?? null}
        currentUserEmail={userResult.data.user?.email ?? null}
      />
    </AuthCard>
  );
}
