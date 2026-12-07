"use client";

import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Smartphone,
  X,
} from "lucide-react";
import { useState } from "react";
import { usePwaInstall } from "@/hooks/usePwaInstall";
import {
  getInstallInstructionsPtBr,
  type InstallPlatform,
} from "@/lib/pwaInstall";

interface InstallAppBannerProps {
  /**
   * "login": exibido exclusivamente na tela /entrar (pode ser dispensado e nunca aparece se já instalado).
   * "settings": exibido dentro de Mais e Configurações -> Perfil e LGPD (sempre acessível).
   */
  variant: "login" | "settings";
}

export function InstallAppBanner({ variant }: InstallAppBannerProps) {
  const {
    mounted,
    isInstalled,
    canNativePrompt,
    platform,
    dismissedOnLogin,
    installing,
    lastOutcome,
    triggerInstall,
    dismissLoginBanner,
  } = usePwaInstall();

  const [showGuide, setShowGuide] = useState(false);
  const [selectedGuidePlatform, setSelectedGuidePlatform] =
    useState<InstallPlatform | null>(null);

  if (variant === "login") {
    if (!mounted || isInstalled || dismissedOnLogin) {
      return null;
    }

    const instructions = getInstallInstructionsPtBr(platform);

    async function handlePrimaryAction() {
      if (canNativePrompt) {
        const outcome = await triggerInstall();
        if (outcome === "manual") {
          setShowGuide(true);
        }
        return;
      }
      setShowGuide((prev) => !prev);
    }

    return (
      <section
        aria-label="Instalar aplicativo BabyCare no celular"
        className="mt-4 rounded-[20px] border border-[#DDD6FE] bg-gradient-to-br from-[#F3EEFF] via-[#FAF8FF] to-[#FFF1F2]/60 p-4 shadow-[0_2px_12px_-2px_rgba(124,58,237,0.12)]"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#7C3AED] text-white shadow-[0_6px_14px_-4px_rgba(124,58,237,0.45)]">
            <Smartphone aria-hidden="true" className="h-5 w-5" />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-extrabold leading-snug text-[#172554]">
                Instale o BabyCare no celular
              </p>
              <button
                type="button"
                onClick={dismissLoginBanner}
                aria-label="Dispensar aviso de instalação"
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#64748B] transition hover:bg-white/80 hover:text-[#172554]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-1 text-xs leading-relaxed text-[#475569]">
              Use em tela cheia com ícone na tela inicial — gratuito e sem
              precisar de loja. Depois você também encontra esta opção em{" "}
              <strong className="text-[#172554]">Configurações</strong>.
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={installing}
                onClick={() => void handlePrimaryAction()}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#6D28D9] disabled:opacity-60"
              >
                {canNativePrompt ? (
                  <>
                    <Download aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>
                      {installing ? "Abrindo instalador..." : "Instalar agora"}
                    </span>
                  </>
                ) : (
                  <>
                    <span>
                      {showGuide ? "Ocultar passo a passo" : "Como instalar"}
                    </span>
                    {showGuide ? (
                      <ChevronUp aria-hidden="true" className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
                    )}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={dismissLoginBanner}
                className="inline-flex min-h-10 cursor-pointer items-center rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#64748B] transition hover:border-[#CBD5E1] hover:text-[#172554]"
              >
                Agora não
              </button>
            </div>
          </div>
        </div>

        {showGuide && (
          <div className="mt-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5">
            <p className="text-xs font-extrabold text-[#172554]">
              Passo a passo — {instructions.platformLabel}
            </p>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              {instructions.browserHint}
            </p>
            <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-[#334155]">
              {instructions.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        )}
      </section>
    );
  }

  // Variante "settings" dentro de Mais e Configurações -> Perfil e LGPD
  const activeGuidePlatform: InstallPlatform =
    selectedGuidePlatform ?? platform;
  const activeInstructions = getInstallInstructionsPtBr(activeGuidePlatform);

  async function handleSettingsInstall() {
    if (canNativePrompt) {
      const outcome = await triggerInstall();
      if (outcome === "manual") {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide((prev) => !prev);
  }

  return (
    <section
      id="instalar-app"
      className="rounded-[24px] border border-[#DDD6FE] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#F3EEFF] text-[#7C3AED]">
            <Smartphone aria-hidden="true" className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-[#172554]">
              Instalar BabyCare no celular (App)
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#64748B]">
              Adicione o ícone do BabyCare na tela inicial para abrir em tela
              cheia como aplicativo, sem custo e sem precisar de loja.
            </p>
          </div>
        </div>

        {mounted && isInstalled && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1 text-xs font-extrabold text-[#047857]">
            <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Instalado neste aparelho</span>
          </span>
        )}
      </div>

      {mounted && isInstalled ? (
        <p className="mt-3 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/60 px-3.5 py-2.5 text-xs leading-relaxed text-[#065F46]">
          Você já está usando o BabyCare instalado neste aparelho. Se quiser
          ajudar outro responsável ou a babá a instalar no celular deles,
          consulte as instruções abaixo.
        </p>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {canNativePrompt && (
            <button
              type="button"
              disabled={installing}
              onClick={() => void handleSettingsInstall()}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl bg-[#7C3AED] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#6D28D9] disabled:opacity-60"
            >
              <Download aria-hidden="true" className="h-4 w-4" />
              <span>
                {installing
                  ? "Abrindo instalador..."
                  : "Instalar aplicativo agora"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowGuide((prev) => !prev)}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-2xl border border-[#7C3AED] bg-[#FAF8FF] px-4 py-2 text-xs font-extrabold text-[#7C3AED] transition hover:bg-[#F3EEFF]"
          >
            <span>
              {showGuide
                ? "Ocultar passo a passo"
                : "Ver como instalar (Android / iPhone)"}
            </span>
            {showGuide ? (
              <ChevronUp aria-hidden="true" className="h-4 w-4" />
            ) : (
              <ChevronDown aria-hidden="true" className="h-4 w-4" />
            )}
          </button>
        </div>
      )}

      {lastOutcome === "dismissed" && !isInstalled && (
        <p className="mt-2.5 text-xs text-[#64748B]">
          Instalação cancelada por agora. Você pode instalar novamente quando
          quiser por aqui.
        </p>
      )}

      {(showGuide || (mounted && isInstalled)) && (
        <div className="mt-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-[#172554]">
              Escolha o aparelho para ver o passo a passo:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "android", label: "Android" },
                  { id: "ios", label: "iPhone" },
                  { id: "desktop", label: "Computador" },
                ] as const
              ).map((item) => {
                const active = activeGuidePlatform === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedGuidePlatform(item.id)}
                    className={`min-h-8 cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition ${
                      active
                        ? "bg-[#7C3AED] text-white"
                        : "border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#A78BFA] hover:text-[#172554]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5">
            <p className="text-xs font-extrabold text-[#172554]">
              {activeInstructions.platformLabel}
            </p>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              {activeInstructions.browserHint}
            </p>
            <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-[#334155]">
              {activeInstructions.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </section>
  );
}
