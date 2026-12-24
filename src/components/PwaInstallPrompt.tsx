import { ArrowDownToLine, CircleHelp, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

type InstallChoice = { outcome: "accepted" | "dismissed"; platform: string };
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<InstallChoice>;
};

const PROMPT_SEEN_KEY = "faseg:pwa-install-prompt-seen:v1";
const INSTALLED_KEY = "faseg:pwa-installed:v1";

type PwaInstallState = { installed: boolean; promptEligible: boolean };

function isStandalone() {
  const standaloneNavigator = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || standaloneNavigator.standalone === true;
}

function readPwaInstallState(): PwaInstallState {
  const runningStandalone = isStandalone();
  try {
    const installed = runningStandalone || localStorage.getItem(INSTALLED_KEY) === "true";
    const promptSeen = localStorage.getItem(PROMPT_SEEN_KEY) === "true";
    return { installed, promptEligible: !installed && !promptSeen };
  } catch (storageError) {
    console.error("Impossible de vérifier l’état d’installation PWA de FASEG.", storageError);
    return { installed: runningStandalone, promptEligible: false };
  }
}

function savePwaFlag(key: string) {
  try {
    localStorage.setItem(key, "true");
  } catch (storageError) {
    console.error("Impossible d’enregistrer l’état d’installation PWA de FASEG.", storageError);
  }
}

export default function PwaInstallPrompt() {
  const { pathname } = useLocation();
  const initialPathname = useRef(pathname).current;
  const isPublicPage = pathname === "/" || pathname === "/equipe-dirigeante";
  const isEnrollmentPage = pathname === "/inscription";
  const isInitialRoute = pathname === initialPathname;
  const isInitialPublicPage = initialPathname === "/" || initialPathname === "/equipe-dirigeante";
  const isInitialEnrollmentPage = initialPathname === "/inscription";
  const [initialInstallState] = useState(readPwaInstallState);
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(initialInstallState.installed);
  const [promptEligible, setPromptEligible] = useState(initialInstallState.promptEligible);
  const [promptVisible, setPromptVisible] = useState(false);
  const [isAppleMobile, setIsAppleMobile] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [publicPromptReady, setPublicPromptReady] = useState(false);

  useEffect(() => {
    if (isStandalone()) savePwaFlag(INSTALLED_KEY);

    if (!isInitialPublicPage) {
      setPublicPromptReady(true);
      return;
    }

    setPublicPromptReady(false);
    const timer = window.setTimeout(() => setPublicPromptReady(true), 8000);
    return () => window.clearTimeout(timer);
  }, [isInitialPublicPage]);

  useEffect(() => {
    if (
      !promptEligible ||
      installed ||
      !isInitialRoute ||
      isInitialEnrollmentPage ||
      (isInitialPublicPage && !publicPromptReady)
    ) {
      return;
    }

    savePwaFlag(PROMPT_SEEN_KEY);
    setPromptEligible(false);
    setPromptVisible(true);
  }, [installed, isInitialEnrollmentPage, isInitialPublicPage, isInitialRoute, promptEligible, publicPromptReady]);

  useEffect(() => {
    if (isEnrollmentPage) setPromptVisible(false);
  }, [isEnrollmentPage]);

  useEffect(() => {
    setIsAppleMobile(
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
    );

    function handleBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
    }

    function handleAppInstalled() {
      savePwaFlag(INSTALLED_KEY);
      setInstalled(true);
      setPromptEligible(false);
      setPromptVisible(false);
      setInstallEvent(null);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (!promptVisible || installed || dismissed || isEnrollmentPage) return null;

  async function handleInstall() {
    setError(null);
    if (!installEvent) {
      setHelpOpen((open) => !open);
      return;
    }

    try {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      setInstallEvent(null);
      if (choice.outcome === "accepted") setDismissed(true);
    } catch (installError) {
      setError(installError instanceof Error ? installError.message : "La demande d’installation n’a pas abouti.");
    }
  }

  return (
    <aside className={`pwa-install${isPublicPage ? " pwa-install--public" : ""}`} aria-label="Installation de l’application FASEG">
      <div className="pwa-install__top">
        <span className="pwa-install__icon"><img src="/assets/images/faseg-icon-192.png?v=2" alt="Logo FASEG Entrepreneuriat" /></span>
        <div className="pwa-install__copy">
          <span className="pwa-install__eyebrow">VOTRE ESPACE, PARTOUT</span>
          <strong>Installer FASEG</strong>
          <small>Un accès rapide, comme une application.</small>
        </div>
        <button className="pwa-install__close" type="button" aria-label="Masquer l’invitation d’installation" onClick={() => setDismissed(true)}>
          <X size={16} />
        </button>
      </div>
      <button
        className="pwa-install__action"
        type="button"
        aria-expanded={helpOpen}
        aria-controls="pwa-install-help"
        onClick={handleInstall}
      >
        {installEvent ? <ArrowDownToLine size={16} /> : <CircleHelp size={16} />}
        {installEvent ? "Installer l’application" : "Comment l’ajouter"}
      </button>
      <div className="pwa-install__help" id="pwa-install-help" role="note" hidden={!helpOpen}>
        {!window.isSecureContext
          ? "L’installation nécessite une adresse HTTPS sécurisée."
          : isAppleMobile
            ? "Ouvrez ce portail dans Safari, touchez Partager, puis « Sur l’écran d’accueil »."
            : "Dans le menu de votre navigateur, choisissez « Installer cette application » ou « Installer le site »."}
      </div>
      {error && <p className="pwa-install__error" role="alert">{error}</p>}
    </aside>
  );
}
