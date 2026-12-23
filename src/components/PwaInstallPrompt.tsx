import { ArrowDownToLine, CircleHelp, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

type InstallChoice = { outcome: "accepted" | "dismissed"; platform: string };
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<InstallChoice>;
};

function isStandalone() {
  const standaloneNavigator = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || standaloneNavigator.standalone === true;
}

export default function PwaInstallPrompt() {
  const { pathname } = useLocation();
  const isPublicPage = pathname === "/" || pathname === "/equipe-dirigeante";
  const isEnrollmentPage = pathname === "/inscription";
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(isStandalone);
  const [isAppleMobile, setIsAppleMobile] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [publicPromptReady, setPublicPromptReady] = useState(false);

  useEffect(() => {
    if (!isPublicPage) {
      setPublicPromptReady(true);
      return;
    }

    setPublicPromptReady(false);
    const timer = window.setTimeout(() => setPublicPromptReady(true), 8000);
    return () => window.clearTimeout(timer);
  }, [isPublicPage]);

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
      setInstalled(true);
      setInstallEvent(null);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (installed || dismissed || isEnrollmentPage || (isPublicPage && !publicPromptReady)) return null;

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
      if (choice.outcome === "accepted") setInstalled(true);
    } catch (installError) {
      setError(installError instanceof Error ? installError.message : "La demande d’installation n’a pas abouti.");
    }
  }

  return (
    <aside className={`pwa-install${isPublicPage ? " pwa-install--public" : ""}`} aria-label="Installation de l’application FASEG">
      <div className="pwa-install__top">
        <span className="pwa-install__icon"><img src="/assets/images/faseg-icon-192.png" alt="Logo FASEG Entrepreneuriat" /></span>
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
