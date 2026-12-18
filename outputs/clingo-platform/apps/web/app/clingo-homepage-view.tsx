import { getImageProps } from "next/image";
import { HomepageClient } from "../components/homepage-client";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getBoard } from "../lib/api";
import { searchAddOnsByService } from "../lib/search-add-ons";

const getHomepageMarkup = (specialistCount?: number) => {
  const html = readFileSync(join(process.cwd(), "public", "clingo-homepage", "index.html"), "utf8");
  const body = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? "";

  return body
    .replace(/<form class="header-not-login__(?:mobile-)?search"[\s\S]*?<\/form>/g, '<div data-provider-search style="display:contents"></div>')
    .replace(/(<div class="home-page__intro-pill">\s*<span>)[^<]*(<\/span>)/, (_, before, after) => `${before}${specialistCount === undefined ? "\u2026" : new Intl.NumberFormat("pl-PL").format(specialistCount)}${after}`)
    .replace(/<script\s+src=["']main\.js["']><\/script>/i, "")
    .replaceAll('src="assets/', 'src="/clingo-homepage/assets/')
    .replaceAll('href="assets/', 'href="/clingo-homepage/assets/')
    .replace(/src="(\/clingo-homepage\/assets\/images\/hero-[^"]+\.png)"/g, (_, src: string) => {
      const { props } = getImageProps({ src, alt: "", width: 1024, height: 1536, sizes: "180px" });
      return `src="${props.src.replaceAll("&", "&amp;")}" srcset="${props.srcSet?.replaceAll("&", "&amp;")}" sizes="180px" width="1024" height="1536" decoding="async"`;
    });
};

const addonImages = Object.fromEntries([
  "mycie-okien", "lodowka", "naczynia", "piekarnik", "okap", "mikrofalowka", "prasowanie", "szafa", "szafki", "kuweta"
].map(name => {
  const src = `/clingo-homepage/assets/icons/addon-${name}.png`;
  return [src, getImageProps({ src, alt: "", width: 70, height: 70 }).props.src];
}));

export async function ClingoHomepageView() {
  // A catalogue outage must not stop visitors from opening the search form.
  const board = await getBoard().catch(() => undefined);
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
      <link
        rel="preload"
        href="/clingo-homepage/assets/backgrounds/background-clingo-home.svg"
        as="image"
        type="image/svg+xml"
        fetchPriority="high"
      />
      <HomepageClient markup={getHomepageMarkup(board?.specialistCount)} images={addonImages} addOnsByService={searchAddOnsByService(board?.listings ?? [])} />
    </>
  );
}
