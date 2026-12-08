"use client";

import { useCallback, useEffect, useState } from "react";
import {
  detectInstallPlatform,
  isStandaloneDisplayMode,
  LOGIN_INSTALL_BANNER_DISMISSED_KEY,
  type InstallPlatform,
} from "@/lib/pwaInstall";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

export interface UsePwaInstallState {
  mounted: boolean;
  isInstalled: boolean;
  canNativePrompt: boolean;
  platform: InstallPlatform;
  dismissedOnLogin: boolean;
  installing: boolean;
  lastOutcome: "accepted" | "dismissed" | null;
  triggerInstall: () => Promise<"accepted" | "dismissed" | "manual">;
  dismissLoginBanner: () => void;
}

export function usePwaInstall(): UsePwaInstallState {
  const [mounted, setMounted] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [platform, setPlatform] = useState<InstallPlatform>("desktop");
  const [dismissedOnLogin, setDismissedOnLogin] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installing, setInstalling] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<
    "accepted" | "dismissed" | null
  >(null);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const nav = window.navigator as NavigatorWithStandalone;
    setPlatform(detectInstallPlatform(nav.userAgent, nav.maxTouchPoints ?? 0));

    const mediaQuery = window.matchMedia("(display-mode: standalone)");
    setIsInstalled(isStandaloneDisplayMode(mediaQuery.matches, nav.standalone));

    try {
      setDismissedOnLogin(
        window.sessionStorage.getItem(LOGIN_INSTALL_BANNER_DISMISSED_KEY) === "1"
      );
    } catch {
      setDismissedOnLogin(false);
    }

    setMounted(true);

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setLastOutcome("accepted");
    };

    const handleDisplayModeChange = (event: MediaQueryListEvent) => {
      setIsInstalled(isStandaloneDisplayMode(event.matches, nav.standalone));
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    mediaQuery.addEventListener?.("change", handleDisplayModeChange);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
      mediaQuery.removeEventListener?.("change", handleDisplayModeChange);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (!deferredPrompt) {
      return "manual" as const;
    }

    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setLastOutcome(choice.outcome);
      if (choice.outcome === "accepted") {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
      return choice.outcome;
    } catch {
      return "manual" as const;
    } finally {
      setInstalling(false);
    }
  }, [deferredPrompt]);

  const dismissLoginBanner = useCallback(() => {
    setDismissedOnLogin(true);
    try {
      window.sessionStorage.setItem(LOGIN_INSTALL_BANNER_DISMISSED_KEY, "1");
    } catch {
      // Ignora erro de storage em modo privado restrito
    }
  }, []);

  return {
    mounted,
    isInstalled,
    canNativePrompt: deferredPrompt !== null,
    platform,
    dismissedOnLogin,
    installing,
    lastOutcome,
    triggerInstall,
    dismissLoginBanner,
  };
}
