# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Jediný používateľ: vlastník. Prihlásenie je zapnuté, registrácia vypnutá — appka nebude mať ďalších používateľov.

## Product Purpose

Life Dashboard je osobný životný dashboard, ktorý spája **financie, úlohy, ciele, návyky a kalendár** na jednom
mieste. Je nástupcom a rozšírením appky Muro (osobné financie): preberá jej stack, konvencie a doterajšie
skúsenosti, dátový model financií rozširuje (nová schéma, nie migrácia starých dát).

Fázovaný vývoj (F0–F7): F0 setup/auth, F1 dizajn systém + shell + Overview (MVP), F2 financie — základ, F3 úlohy,
F4 návyky + ciele, F5 kalendár + integrácie, F6 financie — pokročilé (import, sporenie, dlhy, investície, plán),
F7 PWA + nastavenia + upload videí + polish.

## Positioning

Oproti generickým dashboardom appka stavia vizuál na [[glassmorphism]] nad video pozadím s bohatými animáciami
(4 prepínateľné témy, vlastné video), nie na ploché/minimalistické UI. Oproti Muro rozširuje rozsah z „len
financie" na celý osobný život, pričom zachováva overené konvencie kódu (Next.js, Supabase, Server Actions).

## Operating Context

- Layout: zbaliteľný glass sidebar + topbar na desktope, spodná navigácia + FAB na mobile, command palette
  (Ctrl/Cmd+K) pre navigáciu, rýchle akcie a quick add („výdavok 12,50 jedlo").
- Responzívny web + PWA (instalovateľná appka).
- Hosting: Vercel + Supabase Cloud.
- Jazyk UI: slovensky, mena EUR, routes slovensky (`/financie/transakcie`, `/ulohy`, `/ciele`, `/navyky`, `/kalendar`).
- Moduly: financie (účty, transakcie, rozpočty, import, sporenie, dlhy, investície), úlohy (4 zobrazenia), ciele +
  míľniky + návyky + streaky, kalendár (vlastné udalosti + Google, Apple, Notion integrácie).

## Capabilities and Constraints

- Peniaze sa počítajú v centoch (`bigint`), nikdy float; formát `sk-SK`, EUR.
- Dátový model financií: `accounts` + jedna tabuľka `transactions` so znamienkom, hierarchické `categories`
  (rozdiel oproti Muro, ktoré má oddelené `expenses`/`income` a 7 fixných kategórií) — detaily v
  `vault/wiki/projects/life-dashboard-datovy-model.md`.
- Štruktúra kódu: štandardná Next.js štruktúra (`app/` v koreni, bez `src/`), nie `features/<modul>/` ako navrhovalo
  pôvodné zadanie.
- Stav kódu (9. 11. 2026): čistý Next.js 16.4.5 (React 19.3, Cache Components, Tailwind v4, Supabase SSR,
  Recharts 3, sonner, date-fns, Vitest); jediná implementovaná vec je video pozadie v `app/layout.tsx`.
- Otvorené produktové otázky:
  - Zdroj cien ETF/akcií — Muro používalo Yahoo Finance chart API, Life Dashboard chce vymeniteľný `PriceProvider`
    (nerozhodnuté).
  - Potrebný vzorový export z ČSOB pre F6 (import transakcií).

## Brand Commitments

Názov appky: **Life Dashboard**. Vizuálna identita (glass + video pozadie, 4 témy) je záväzná — pozri
`vault/wiki/projects/life-dashboard-dizajn-system.md` a zodpovedajúci `kod/DESIGN.md`.

## Evidence on Hand

- Pôvodné zadanie: `vault/raw/life-dashboard-spec.md`.
- Referenčné obrázky vizuálu: `vault/raw/assets/` (`ref-revenuepulse-midnight.png`, `ref-capi-amber.png`,
  `ref-glassy-widgets.png`).
- Dodané video pozadie: `public/videos/ink-violet-720-v1.mp4` (nahrádza staršie `background.mp4`, ktoré sa vo F1 zmaže).
- Appka Muro (predchodca) ako zdroj overených konvencií a skúseností — nie je priamym zdrojom dát (žiadna migrácia).

## Product Principles

- Jeden používateľ, jedna appka na celý osobný život — nie viacero oddelených nástrojov.
- Vizuál (glass + video + animácie) je rovnocenná súčasť produktu, nielen kozmetika navrch funkcií.
- Rozširuj Muro, nerozbíjaj ho: prevzaté konvencie a skúsenosti sa menia len s explicitným rozhodnutím.
- Dátum a mena sa počítajú správne pre jedného slovenského používateľa (`Europe/Bratislava`, centy, `sk-SK`).
- Postupuj fázovane (F0–F7); rozhodnutia a stav fázy sa zapisujú do wiki, nie len do kódu.

## Accessibility & Inclusion

Kontrast min. WCAG AA aj nad najsvetlejším miestom video pozadia, plné ovládanie klávesnicou, viditeľný focus ring,
rešpektovanie `prefers-reduced-motion` a `prefers-reduced-transparency` (fallback `glass-solid`).
