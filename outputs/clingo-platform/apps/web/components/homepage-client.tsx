"use client";

import Script from "next/script";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ProviderNameSearch } from "./provider-name-search";
import type { SearchAddOns } from "../lib/search-add-ons";
import type { MouseEvent } from "react";

export type HomepageSearchOptions = { initialValues?: Record<string, string>; addOns?: Array<{ id: string; label: string }>; addOnsByService?: SearchAddOns; persistSearch?: boolean; requireServiceForAddons?: boolean };

declare global {
  interface Window {
    initializeClingoHomepage?: (root: HTMLElement, navigate: (href: string) => void, images: Record<string, string>, options?: HomepageSearchOptions) => () => void;
  }
}

export function HomepageClient({ markup, images, addOnsByService }: { markup: string; images: Record<string, string>; addOnsByService: SearchAddOns }) {
  const root = useRef<HTMLDivElement>(null);
  const html = useMemo(() => ({ __html: markup }), [markup]);
  const cleanup = useRef<(() => void) | undefined>(undefined);
  const router = useRouter();
  const [searchTargets, setSearchTargets] = useState<HTMLElement[]>([]);
  const initialize = useCallback(() => {
    cleanup.current?.();
    if (root.current) cleanup.current = window.initializeClingoHomepage?.(root.current, href => router.push(href), images, { addOnsByService, persistSearch: true, requireServiceForAddons: true });
  }, [router, images, addOnsByService]);

  useEffect(() => {
    setSearchTargets(Array.from(root.current?.querySelectorAll<HTMLElement>("[data-provider-search]") ?? []));
  }, [markup]);

  useEffect(() => {
    initialize();
    return () => { cleanup.current?.(); cleanup.current = undefined; };
  }, [initialize]);

  useEffect(() => {
    router.prefetch("/tablica-ogloszen");
  }, [router]);

  function followLink(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
    if (!link || link.target || link.hasAttribute("download")) return;
    const url = new URL(link.href);
    if (url.origin !== window.location.origin || !["http:", "https:"].includes(url.protocol)) return;
    if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) return;
    event.preventDefault();
    router.push(`${url.pathname}${url.search}${url.hash}`);
  }

  return (
    <>
      <div data-clingo-homepage ref={root} onClick={followLink} dangerouslySetInnerHTML={html} />
      {searchTargets.map((target, index) => createPortal(<ProviderNameSearch className={index ? "header-not-login__mobile-search" : "header-not-login__search"} inputId={index ? "header-search-mobile" : "header-search"} />, target))}
      <Script src="/clingo-homepage/main.js" strategy="afterInteractive" onReady={initialize} />
    </>
  );
}
