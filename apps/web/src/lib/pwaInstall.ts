export type InstallPlatform = "ios" | "android" | "desktop";

export const LOGIN_INSTALL_BANNER_DISMISSED_KEY =
  "babycare:login-install-banner-dismissed:v1";

export interface InstallInstructions {
  platformLabel: string;
  browserHint: string;
  steps: string[];
}

export function detectInstallPlatform(
  userAgent: string,
  maxTouchPoints = 0
): InstallPlatform {
  const ua = userAgent.toLowerCase();

  const isIosDevice =
    /iphone|ipad|ipod/.test(ua) ||
    (ua.includes("macintosh") && maxTouchPoints > 1);

  if (isIosDevice) {
    return "ios";
  }

  if (ua.includes("android")) {
    return "android";
  }

  return "desktop";
}

export function isStandaloneDisplayMode(
  matchMediaStandalone: boolean,
  navigatorStandalone?: boolean
): boolean {
  return Boolean(matchMediaStandalone || navigatorStandalone);
}

export function getInstallInstructionsPtBr(
  platform: InstallPlatform
): InstallInstructions {
  if (platform === "ios") {
    return {
      platformLabel: "iPhone / iPad (Safari)",
      browserHint: "Abra o BabyCare pelo navegador Safari para instalar.",
      steps: [
        "Toque no botão Compartilhar (quadrado com seta para cima) na barra inferior do Safari.",
        'Role as opções e toque em "Adicionar à Tela de Início".',
        'Confirme tocando em "Adicionar" no canto superior direito.',
      ],
    };
  }

  if (platform === "android") {
    return {
      platformLabel: "Android (Chrome)",
      browserHint: "Funciona no Google Chrome e navegadores compatíveis.",
      steps: [
        "Toque no menu do navegador (três pontinhos ⋮) no canto superior direito.",
        'Toque em "Instalar aplicativo" ou "Adicionar à tela inicial".',
        'Confirme tocando em "Instalar" para criar o ícone do BabyCare.',
      ],
    };
  }

  return {
    platformLabel: "Computador (Chrome / Edge)",
    browserHint: "Você pode instalar o BabyCare como aplicativo no computador ou no celular.",
    steps: [
      "Clique no ícone de instalação na barra de endereço do navegador (ou abra o menu ⋮).",
      'Selecione "Instalar BabyCare" (ou "Salvar e compartilhar → Instalar página como aplicativo").',
      "No celular, abra este mesmo endereço no Chrome (Android) ou Safari (iPhone) para criar o ícone na tela inicial.",
    ],
  };
}
