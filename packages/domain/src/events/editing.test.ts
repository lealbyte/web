import { describe, expect, it } from "vitest";
import {
  canUserEditEvent,
  formatRevisionFieldDiffs,
  hasUnsavedChanges,
  isConcurrentEditConflictError,
} from "./editing";

describe("Regras puras de edição de registros e histórico de revisões", () => {
  it("aplica exatamente a matriz de permissões por papel, autoria e acesso à saúde", () => {
    const adminPerms = {
      canEditAnyEvent: true,
      canEditOwnEvents: true,
      canViewHealthNotes: true,
    };
    const caregiverPerms = {
      canEditAnyEvent: false,
      canEditOwnEvents: true,
      canViewHealthNotes: true,
    };
    const caregiverNoHealthPerms = {
      canEditAnyEvent: false,
      canEditOwnEvents: true,
      canViewHealthNotes: false,
    };
    const viewerPerms = {
      canEditAnyEvent: false,
      canEditOwnEvents: false,
      canViewHealthNotes: false,
    };

    // Administrador edita qualquer registro
    expect(
      canUserEditEvent({
        isAdmin: true,
        userId: "u-admin",
        permissions: adminPerms,
        event: { created_by: "u-baba", event_type: "medication" },
      }),
    ).toBe(true);

    // Cuidador edita o próprio evento de alimentação, mas não o de outro membro
    expect(
      canUserEditEvent({
        isAdmin: false,
        userId: "u-baba",
        permissions: caregiverPerms,
        event: { created_by: "u-baba", event_type: "feeding" },
      }),
    ).toBe(true);
    expect(
      canUserEditEvent({
        isAdmin: false,
        userId: "u-baba",
        permissions: caregiverPerms,
        event: { created_by: "u-mae", event_type: "feeding" },
      }),
    ).toBe(false);

    // Cuidador com canEditAnyEvent concedido pela família pode editar registro de outro membro
    expect(
      canUserEditEvent({
        isAdmin: false,
        userId: "u-baba",
        permissions: {
          canEditAnyEvent: true,
          canEditOwnEvents: true,
          canViewHealthNotes: true,
        },
        event: { created_by: "u-mae", event_type: "diaper" },
      }),
    ).toBe(true);

    // Sem canViewHealthNotes não edita saúde ou medicamento nem se for próprio
    expect(
      canUserEditEvent({
        isAdmin: false,
        userId: "u-baba",
        permissions: caregiverNoHealthPerms,
        event: { created_by: "u-baba", event_type: "health_note" },
      }),
    ).toBe(false);
    expect(
      canUserEditEvent({
        isAdmin: false,
        userId: "u-baba",
        permissions: caregiverNoHealthPerms,
        event: { created_by: "u-baba", event_type: "medication" },
      }),
    ).toBe(false);

    // Viewer nunca edita
    expect(
      canUserEditEvent({
        isAdmin: false,
        userId: "u-viewer",
        permissions: viewerPerms,
        event: { created_by: "u-viewer", event_type: "sleep" },
      }),
    ).toBe(false);
  });

  it("formata revisões antes/depois em português claro respeitando o fuso horário", () => {
    const diffs = formatRevisionFieldDiffs(
      {
        changed_fields: [
          "feeding.amount",
          "feeding.feeding_type",
          "diaper.rash_observed",
          "health.temperature_celsius",
          "occurred_at",
          "notes",
        ],
        before_snapshot: {
          event_type: "feeding",
          occurred_at: "2026-12-08T13:00:00Z",
          notes: "Tomou devagar",
          feeding: {
            feeding_type: "bottle_formula",
            amount: 120,
          },
          diaper: {
            rash_observed: false,
          },
          health: {
            temperature_celsius: 36.5,
          },
        },
        after_snapshot: {
          event_type: "feeding",
          occurred_at: "2026-12-08T14:30:00Z",
          notes: "Tomou tudo com boa aceitação",
          feeding: {
            feeding_type: "bottle_breast_milk",
            amount: 150,
          },
          diaper: {
            rash_observed: true,
          },
          health: {
            temperature_celsius: 37.8,
          },
        },
      },
      "America/Sao_Paulo",
    );

    expect(diffs).toHaveLength(6);
    expect(diffs[0]).toEqual({
      fieldKey: "feeding.amount",
      label: "Quantidade",
      beforeLabel: "120",
      afterLabel: "150",
    });
    expect(diffs[1]?.afterLabel).toBe("Mamadeira (leite materno)");
    expect(diffs[2]).toEqual({
      fieldKey: "diaper.rash_observed",
      label: "Assadura observada",
      beforeLabel: "Não",
      afterLabel: "Sim",
    });
    expect(diffs[3]?.beforeLabel).toBe("36,5 °C");
    expect(diffs[3]?.afterLabel).toBe("37,8 °C");
    expect(diffs[4]?.beforeLabel).toContain("08/12/2026");
    expect(diffs[4]?.beforeLabel).toContain("10:00");
    expect(diffs[4]?.afterLabel).toContain("11:30");
  });

  it("detecta alterações não salvas de forma determinística e reconhece conflitos de concorrência", () => {
    expect(
      hasUnsavedChanges(
        { notes: "  Mesmo texto ", amount: 120, extra: undefined },
        { amount: 120, notes: "Mesmo texto", extra: null },
      ),
    ).toBe(false);

    expect(
      hasUnsavedChanges(
        { notes: "Original", amount: 120 },
        { notes: "Corrigido", amount: 120 },
      ),
    ).toBe(true);

    expect(
      isConcurrentEditConflictError(
        "CONCURRENT_EDIT_CONFLICT: Este registro foi alterado por Maria em outra sessão.",
      ),
    ).toBe(true);
    expect(isConcurrentEditConflictError("SQLSTATE 40001 serialization")).toBe(
      true,
    );
    expect(isConcurrentEditConflictError("Erro genérico de rede")).toBe(false);
  });
});
