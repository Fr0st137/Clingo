"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { CSSProperties, useEffect, useRef, useState } from "react";
import { ProviderNameSearch } from "./provider-name-search";

type TopbarProps = {
  isMenuOpen?: boolean;
  onMenuToggle?: () => void;
};

const assetPath = (path: string) => `/clingo-homepage/${path}`;

export function Topbar({ isMenuOpen = false, onMenuToggle }: TopbarProps) {
  const router = useRouter();
  const [panelType, setPanelType] = useState<"notification" | "favorites" | "chat">("notification");
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [isAccountPanelOpen, setIsAccountPanelOpen] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(isMenuOpen);
  const panelMenu = useRef<HTMLDivElement>(null);

  const effectiveMobileOpen = isMenuOpen || isMobileOpen;
  const panelCopy = {
    notification: {
      destination: "/zamowienia",
      title: "Powiadomienia",
      text: "Zaloguj się, aby otrzymywać powiadomienia o zamówieniach, statusach i promocjach."
    },
    favorites: {
      destination: "/ulubione",
      title: "Ulubione",
      text: "Zaloguj się i twórz listę ulubionych, aby łatwo wracać do najciekawszych propozycji."
    },
    chat: {
      destination: "/chat",
      title: "Chat",
      text: "Zaloguj się, aby korzystać z chatu i łatwo komunikować się z usługodawcami."
    }
  };

  useEffect(() => {
    setIsAuthenticated(document.cookie.split("; ").some((cookie) => cookie === "clingo-auth=1"));
  }, []);

  useEffect(() => {
    if (!isPanelOpen) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !panelMenu.current?.contains(event.target)) setIsPanelOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      panelMenu.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')?.focus();
      setIsPanelOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isPanelOpen]);

  const togglePanel = (nextPanelType: "notification" | "favorites" | "chat") => {
    const shouldClose = isPanelOpen && panelType === nextPanelType;
    setPanelType(nextPanelType);
    setIsPanelOpen(!shouldClose);
    setIsAccountPanelOpen(false);
  };

  const toggleAccountPanel = () => {
    setIsPanelOpen(false);
    setIsAccountPanelOpen((value) => !value);
  };

  const toggleMobile = () => {
    setIsPanelOpen(false);
    setIsAccountPanelOpen(false);
    setIsMobileOpen((value) => !value);
    onMenuToggle?.();
  };

  return (
    <>
      <header
        className={`header-not-login clingo-app-header${effectiveMobileOpen ? " is-mobile-menu-open" : ""}`}
        style={{ "--color-white": "#ffffff" } as CSSProperties}
      >
        <div className="header-not-login__inner">
          <div className="header-not-login__left-group">
            <Link className="header-not-login__logo" href="/home" aria-label="Clingo">
              <img src={assetPath("assets/images/logo-clingo-color-new.png")} alt="Clingo" width={117} height={36} />
            </Link>

            <nav className="header-not-login__nav" aria-label="Główna nawigacja">
              <Link className="header-not-login__nav-link header-not-login__nav-link--narrow" href="/home#jak-to-dziala">
                Jak to działa?
              </Link>
              <Link className="header-not-login__nav-link" href="/standardy-uslug">
                Standardy usług Clingo
              </Link>
            </nav>
          </div>

          <ProviderNameSearch className="header-not-login__search" inputId="header-search" />

          <div className="header-not-login__actions" aria-label="Szybkie akcje">
            <div
              ref={panelMenu}
              className={`header-not-login__notifications-menu${isPanelOpen ? " is-open" : ""}`}
              data-panel-type={panelType}
            >
              <div className="header-not-login__notifications-icons">
                <button
                  className="header-not-login__icon-button header-not-login__icon-button--notification"
                  type="button"
                  aria-label="Powiadomienia"
                  aria-expanded={isPanelOpen && panelType === "notification"}
                  aria-controls="header-action-panel"
                  onClick={() => togglePanel("notification")}
                >
                  <img src={assetPath("assets/icons/header-notification-bell.svg")} alt="" width={16} height={16} />
                </button>

                <button
                  className="header-not-login__icon-button header-not-login__icon-button--favorites"
                  type="button"
                  aria-label="Ulubione"
                  aria-expanded={isPanelOpen && panelType === "favorites"}
                  aria-controls="header-action-panel"
                  onClick={() => isAuthenticated ? router.push("/ulubione") : togglePanel("favorites")}
                >
                  <img src={assetPath("assets/icons/header-heart.svg")} alt="" width={16} height={16} />
                </button>

                <button
                  className="header-not-login__icon-button"
                  type="button"
                  aria-label="Wiadomości"
                  aria-expanded={isPanelOpen && panelType === "chat"}
                  aria-controls="header-action-panel"
                  onClick={() => togglePanel("chat")}
                >
                  <img src={assetPath("assets/icons/header-chat.svg")} alt="" width={16} height={16} />
                </button>
              </div>

              <div id="header-action-panel" className="header-not-login__notifications-panel" role="region" aria-label={panelCopy[panelType].title}>
                <img
                  className="header-not-login__notifications-shape"
                  width={325}
                  height={262}
                  src={assetPath("assets/images/header-notifications-shape.svg")}
                  alt=""
                  aria-hidden="true"
                />
                <div className="header-not-login__notifications-divider" aria-hidden="true" />

                <div className="header-not-login__notifications-content">
                  <p className="header-not-login__notifications-title">{panelCopy[panelType].title}</p>
                  <p className="header-not-login__notifications-text">{panelCopy[panelType].text}</p>
                  <Link className="header-not-login__notifications-login" href={`/logowanie?next=${encodeURIComponent(panelCopy[panelType].destination)}`}>
                    Zaloguj się
                  </Link>
                  <p className="header-not-login__notifications-register">
                    Nie masz konta? <Link href={`/logowanie?mode=register&next=${encodeURIComponent(panelCopy[panelType].destination)}`}>Zarejestruj się</Link>
                  </p>
                </div>
              </div>
            </div>

            <div className="relative">
              {isAuthenticated ? (
                <Link className="header-not-login__account-button" href="/zamowienia">
                  Moje konto
                </Link>
              ) : (
                <button
                  aria-expanded={isAccountPanelOpen}
                  className="header-not-login__account-button border-0"
                  onClick={toggleAccountPanel}
                  type="button"
                >
                  Moje konto
                </button>
              )}

              {!isAuthenticated && isAccountPanelOpen ? (
                <div className="absolute right-0 top-[calc(100%+12px)] z-50 w-[300px] rounded-[20px] border border-[#e6edf3] bg-white p-5 text-[#2e3b4c] shadow-[0px_12px_32px_rgba(35,77,126,0.16)]">
                  <p className="m-0 text-[18px] font-semibold leading-6">Moje konto</p>
                  <p className="mb-4 mt-2 text-[14px] leading-5 text-[#7c8691]">
                    Zaloguj się albo utwórz konto, żeby przejść do panelu i rezerwacji.
                  </p>
                  <Link
                    className="flex h-[42px] items-center justify-center rounded-[100px] bg-[#0079de] text-[14px] font-semibold text-white"
                    href="/logowanie?next=/zamowienia"
                  >
                    Zaloguj się
                  </Link>
                  <p className="mb-0 mt-3 text-center text-[14px] leading-5 text-[#7c8691]">
                    Nie masz konta?{" "}
                    <Link className="font-semibold text-[#0079de]" href="/logowanie?mode=register&next=/zamowienia">
                      Zarejestruj się
                    </Link>
                  </p>
                </div>
              ) : null}
            </div>

            <div className="header-not-login__contractor-menu">
              <button className="header-not-login__contractor-button" type="button" aria-haspopup="true">
                <span>Dla Wykonawców</span>
                <img src={assetPath("assets/icons/header-angle-down.svg")} alt="" aria-hidden="true" width={14} height={14} />
              </button>

              <div className="header-not-login__contractor-dropdown" aria-label="Menu dla wykonawców">
                <a className="header-not-login__contractor-dropdown-link" href="/dla-wykonawcow">
                  Zaloguj się
                </a>
                <a className="header-not-login__contractor-dropdown-link" href="/dla-wykonawcow?mode=register">
                  Zostań Wykonawcą
                </a>
              </div>
            </div>

            <button
              className="header-not-login__mobile-toggle"
              type="button"
              aria-label="Otwórz menu"
              aria-expanded={effectiveMobileOpen}
              onClick={toggleMobile}
            >
              <span />
              <span />
              <span />
            </button>
          </div>

          <div className="header-not-login__mobile-backdrop" onClick={toggleMobile} />
          <div className="header-not-login__mobile-menu">
            <ProviderNameSearch className="header-not-login__mobile-search" inputId="header-search-mobile" onNavigate={toggleMobile} />

            <nav className="header-not-login__mobile-nav" aria-label="Mobilna nawigacja">
              <Link className="header-not-login__mobile-link" href="/home#jak-to-dziala">
                Jak to działa?
              </Link>
              <Link className="header-not-login__mobile-link" href="/standardy-uslug">
                Standardy usług Clingo
              </Link>
              <Link className="header-not-login__mobile-link" href="/ulubione">
                Ulubione
              </Link>
              <Link className="header-not-login__mobile-link" href="/logowanie?next=/zamowienia">
                Moje konto
              </Link>
              <a className="header-not-login__mobile-link" href="/dla-wykonawcow">Panel wykonawcy</a>
            </nav>
          </div>
        </div>
      </header>
    </>
  );
}
