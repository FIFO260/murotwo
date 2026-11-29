---
name: Life Dashboard
description: Flat dark glass nad video pozadím (vstavané alebo vlastné), 4 farebné témy
colors:
  ink-violet-accent: "#7c5cff"
  ink-violet-accent-contrast: "#c6f432"
  midnight-accent: "#38d4f0"
  midnight-accent-contrast: "#6c7cff"
  amber-accent: "#f97316"
  amber-accent-contrast: "#d9c9a8"
  ember-accent: "#b44cf0"
  ember-accent-contrast: "#d8b4fe"
  positive: "#34d399"
  negative: "#ff95a8"
  warning: "#fbbf24"
  glass-fill-base: "rgb(10, 10, 16)"
  accent-foreground: "#0a0a10"
  text-primary: "rgba(255, 255, 255, 1)"
typography:
  display:
    fontFamily: "Space Grotesk, ui-sans-serif, system-ui, sans-serif"
  body:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
rounded:
  glass: "22px"
  glass-sm: "13px"
components:
  button-primary:
    backgroundColor: "{colors.ink-violet-accent}"
    textColor: "{colors.accent-foreground}"
    rounded: "{rounded.glass-sm}"
    padding: "8px 16px"
  button-secondary:
    backgroundColor: "rgba(10, 10, 16, 0.63)"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.glass-sm}"
    padding: "8px 16px"
  card:
    backgroundColor: "rgba(10, 10, 16, 0.52)"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.glass}"
    padding: "20px"
  input:
    backgroundColor: "rgba(10, 10, 16, 0.45)"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.glass-sm}"
    padding: "8px 12px"
---

# Design System: Life Dashboard

## Overview

**Creative North Star: "Sklo nad svetlom"**

Life Dashboard je osobný dashboard postavený na sklenených plochách plávajúcich nad pohyblivým video pozadím
(vstavané video Atrament alebo vlastná fotka/video z Nastavení). Vizuálna hierarchia vzniká priehľadnosťou
a blur, nikdy ohraničeniami ani tieňom — každá plocha je priehľadná vrstva bez hrany, highlightu či shadow (**The
Flat Glass Rule**). Prvá implementácia niesla 1px svetelnú hranu (gradient) + vnútorný highlight; po živom A/B/C
porovnaní na `/dev/ui` bol tento efekt zamietnutý ako lesklé/3D sklo ("Windows 7 Aero") — vybraná bola plochá,
bezhraničná verzia. Jediná výnimka: `GlassInput`/`GlassSelectTrigger` dostali späť tenký hairline border, pretože
prázdne pole bez vlastného obsahu sa bez neho stráca úplne proti tmavému pozadiu — funkčná afordancia pre
interaktívny prvok, nie dekorácia.

Systém má 4 farebné témy — prepínanie bez reloadu cez `data-theme` na `<html>` mení accent, 2. accent a paletu
grafov naraz. **Téma nemení pozadie** (F7 N0, 28. 11. 2026): gradientové bloby `midnight`/`amber`/`ember` boli
zrušené; pozadie sa volí zvlášť v Nastaveniach (vstavané video alebo max. 5 vlastných fotiek/videí).

**Key Characteristics:**
- Vrstvenie: video/fotka → scrim (kontrast, `--scrim-opacity`) → sklenené karty (žiadny ďalší efekt medzi nimi)
  → overlaye (dialógy, command palette).
- Štyri úrovne priehľadnosti (`subtle`/`glass`/`strong`/`solid`), rozostup medzi nimi nesie hierarchiu namiesto
  kresby na okraji.
- Kontrast je meraný, nie odhadovaný: každá farebná/alfa zmena bola overená proti reálne vyrenderovanému
  najjasnejšiemu bodu (video frame alebo gradient blob), vrátane priameho pixel-samplingu zo screenshotov keď
  mechanický nástroj dával falošné výsledky (pozri Do's and Don'ts).
- Prístupnosť (kontrast, klávesnica, `prefers-reduced-motion`/`-transparency`/`-contrast`) je záväzná súčasť
  systému, nie voliteľná vrstva.

## Colors

Farba je viazaná na aktívnu tému (accent + accent-contrast + 6 chart farieb); sémantické farby (positive/negative/
warning) sú identické vo všetkých témach — význam (príjem/výdavok/limit) nesmie závisieť od dekoratívnej accent
farby témy.

### Primary (téma `ink-violet`, default)
- **Ink Violet** (`#7c5cff`): primárny accent — CTA, aktívne stavy, focus ring. Viazaná na dodané video
  `ink-violet-720-v1.mp4`.

### Secondary (téma `ink-violet`)
- **Lime Pulse** (`#c6f432`): accent-contrast, dekoratívny kontrastný bod — nikdy nenesie sémantiku
  pozitívne/negatívne (na to slúži `--positive`/`--negative` nižšie).

### Ostatné témy
- **Midnight Azure** (téma `midnight`, accent `#38d4f0`, accent-contrast `#6c7cff` indigo): elektricko-modrá,
  inšpirácia RevenuePulse.
- **Amber Orange** (téma `amber`, accent `#f97316`, accent-contrast `#d9c9a8` piesková/krémová): teplá
  oranžová, inšpirácia Capi. Accent presunutý z pôvodného `#f59e0b` (kolidoval s `--warning`,
  deltaE76 16.8 → 42.6).
- **Ember Rose** (téma `ember`, accent `#b44cf0` fialová — nezmenená, accent-contrast `#d8b4fe` jemná lila):
  inšpirácia Glassy widgets. Accent-contrast presunutý z pôvodného `#ff5c7a`
  (kolidoval s `--negative`, deltaE76 10.2 → 42.4).

### Semantic (identické vo všetkých témach)
- **Positive** (`#34d399`): príjem, kladná zmena, úspech.
- **Negative** (`#ff95a8`): výdavok, záporná zmena, chyba. Zosvetlená z pôvodného `#fb7185` — ako text (napr.
  form error) padala pod WCAG AA proti tmavému sklu.
- **Warning** (`#fbbf24`): blížiaci sa limit, upozornenie.

### Neutral — úrovne skla
Tmavo tónovaná výplň (`rgb(10, 10, 16)`), nikdy biela — biele sklo nad jasným video frame-om robilo text
nečitateľný (zmerané, nie odhadnuté).

- **Glass Subtle** (alfa 0.45, bez vlastného blur): `GlassInput`/`GlassSelect` (+ hairline border, pozri
  Components), vnorené prvky v karte.
- **Glass** (alfa 0.52, blur 22px, saturate 128%): bežné karty.
- **Glass Strong** (alfa 0.63, blur 36px): sidebar, dialógy, command palette, badge, skeleton.
- **Glass Solid** (alfa 0.85): fallback pre `prefers-reduced-transparency`, badge pozadie.

### Text-opacity škála
- **Text Primary** (biela, alfa 1): nadpisy, hlavné hodnoty.
- **Text Secondary** (biela, alfa 0.82): popisy, labely formulárov.
- **Text Muted** (biela, alfa 0.62): meta text, placeholder.
- **Text Disabled** (biela, alfa 0.4): disabled stavy — WCAG nevyžaduje AA kontrast pre disabled ovládacie prvky.
- **Accent Foreground** (`#0a0a10`): text na plnej accent farbe (primary button, aktívny tab) — biely text tu
  padal pod AA v 3 zo 4 tém (midnight 1.77:1!), tmavý funguje všade (4.54–11.13:1).

### Named Rules
**The No Nested Blur Rule.** Sklenená plocha sa nikdy neumiestňuje priamo na inú sklenenú (blurovanú) plochu —
`glass` vnútri `glass-strong` dialógu musí mať vlastnú, nižšiu úroveň (`glass-subtle`) alebo žiadny vlastný blur.

**The Same-Hue-On-Itself Trap.** Farebný text na pozadí tónovanom tou istou farbou meria zle (overené: badge
pozadie tónované vlastnou tone farbou dávalo 2.77:1 pre negative text). Sémantický text patrí na neutrálne tmavé
pozadie (`glass-strong`/`glass-solid`), farebná identifikácia ide cez border, nie cez fill.

## Typography

**Display Font:** Space Grotesk (s `ui-sans-serif, system-ui, sans-serif` fallbackom) — nadpisy, veľké čísla
(`StatTile`).
**Body Font:** Geist (rovnaký fallback) — bežný text, labely.

**Character:** Oba cez `next/font/google`, `latin-ext` subset — plná slovenská diakritika bez výpadkov, aj pri
`tabular-nums` pre čísla.

### Škála nadpisov (F7 blok L)
| úroveň | kde | trieda |
|---|---|---|
| h1 stránky | `SectionHeader` (predvolené `level="page"`), na Prehľade `sr-only` | `font-display text-xl sm:text-2xl font-semibold` |
| h2 karty / sekcie / dialógu | `SectionHeader level="card"`, `StatTile labelLevel="card"`, sekcie Nastavení, dialógy a sheety | `font-display text-lg font-semibold` |
| h3 pod-nadpis v karte | „Farby", „Pozadie", „Pozície"… | `text-sm font-semibold` (alebo `font-medium text-text-secondary`) |
| veľké čísla | `StatTile` | `font-display text-3xl tabular-nums` — nie nadpis, ale hodnota |

Predtým bol h1 stránky `text-lg` — rovnaký ako každý titulok karty, takže stránka nemala vrchný stupeň. Potom
(do F7 bloku A) karty používali ten istý `SectionHeader` ako stránka: viac h1 na stránke a titulky kariet vo
veľkosti titulku stránky — odtiaľ `level="card"`.

### Named Rules
**The Tabular Numbers Rule.** Všetky číselné hodnoty, ktoré sa môžu meniť vedľa seba v riadku (sumy, počítadlá,
kalendárne dáta, hodiny), používajú `tabular-nums`, aby sa pri zmene nehýbala šírka.

## Layout

Desktop (`lg:` a vyššie): zbaliteľný glass `Sidebar` (stav v `localStorage`) + sticky `Topbar` (pozdrav, dátum
a čas po minútach, vyhľadávanie, „+"). Mobil: `BottomNav` (sklenená pilulka: Prehľad / Financie / Úlohy / Viac) +
`Fab`; `Topbar` na telefóne nie je sticky a nemá „+". **„+" (Fab aj hlavička) ide podľa stránky**
(`CreateActionProvider`): Úlohy → nová úloha, Kalendár → nová udalosť, Návyky → nový návyk, Ciele → nový cieľ,
inde nová transakcia; rýchle zapisovanie ostáva na ⌘⇧E. Všetky moduly existujú —
jeden zoznam v `lib/nav-items.ts` pre sidebar, spodnú navigáciu, „Viac" aj palette (stav „čoskoro" zrušený v F7).
Téma sa mení len v Nastaveniach (a príkazom v palette). Globálny `CommandPalette` (`cmdk`, Ctrl/Cmd+K): navigácia,
prepnutie témy, odhlásenie, rýchle zapisovanie. Odkaz „Preskočiť na obsah" (`#obsah`) je prvý prvok shellu.

**iPhone (inštalovaná PWA):** pozadie od okraja po okraj cez status bar aj home indikátor; na telefóne stránka
scrolluje v `ShellScroll` medzi safe areas a nič iné do nich nemaľuje (žiadny pruh, gradient ani `theme-color`).

Overview (`/`): bento grid (`grid-flow-row-dense`), jeden stĺpec → `sm:` 2 → `lg:` 3, riadky 1+2 / 1+1+1 / 2+1 /
2+1. Poradie: dnešné úlohy + nadchádzajúce udalosti (čo teraz) → návyky, počasie, čisté imanie → financie mesiaca,
portfólio → ciele, platby. Karta s hodinami bola zrušená (F7 blok A): opakovala dátum z hlavičky a zaberala
najcennejšie miesto; čas je v hlavičke.

**Financie:** pod-navigácia má dennodenné sekcie (Prehľad, Transakcie, Rozpočty, Platby, Sporenie, Dlhy,
Investície) a „Ďalšie" (Plán, Účty, Kategórie); otvorená sekcia z „Ďalšie" sa ukáže aj v riadku. Riadok sa na
okraji stmieva (mask), keď za ním sú ďalšie položky. **Kalendár na telefóne:** len agenda, bez prepínača zobrazenia.

## Elevation & Depth

Hĺbka vzniká kombináciou priehľadnosti a blur, nikdy box-shadow vrstvami ani svetelnou hranou: žiadny border,
žiadny gradient, žiadny shadow na karte/paneli/dialógu. Vyššia úroveň skla (vyššia alfa/väčší blur) = vizuálne
bližšie k používateľovi (sidebar, dialógy, palette > bežné karty > vnorené prvky) — hierarchia vzniká rozostupom
alfy medzi úrovňami, nie kresbou na okraji.

### Named Rules
**The Flat Glass Rule.** Sklenená plocha sa odlišuje od pozadia len priehľadnosťou (`--glass-*-bg`) a
`backdrop-blur` + `backdrop-saturate` — nikdy border, gradient hrana, vnútorný highlight ani box-shadow.
`prefers-contrast: more` dostáva nepriehľadnejší fill namiesto zvýraznenej hrany (niet už čo zvýrazniť).

**The Functional Border Exception.** `GlassInput` a `GlassSelectTrigger` sú jediné komponenty s borderom
(`white/10`, hairline) — nemajú vlastný obsah, ktorý by ich inak odlíšil od pozadia, keď sú prázdne. Toto je
afordancia pre interaktívny prvok, nie estetika; žiadny iný glass komponent ju nedostáva.

## Shapes

Zaoblenie: 22px na bežných plochách (karty, panely, dialógy — `--radius-glass`), 13px na malých prvkoch (badge,
input, tlačidlo — `--radius-glass-sm`). Žiadne ostré rohy na sklenených plochách — zaoblenie je súčasť
„sklenenosti", nie len štýl. Floating FAB (mobil) je jediný plne kruhový prvok (`rounded-full`) — zámerný kontrast
k inak mäkko-hranatému jazyku, signalizuje "akcia navyše, nie obsah".

## Components

Priamo na `radix-ui` primitívach (nie shadcn/ui — CLI registry nebol v tomto prostredí dostupný), `cva` + `cn()`.
Všetky demonštrované na `/dev/ui`.

### Buttons (`GlassButton`)
- **Shape:** `--radius-glass-sm` (13px).
- **Primary:** plný `--accent` fill, text `--accent-foreground` (nie biela — pozri Colors).
- **Secondary:** `glass-strong` fill, text primary, bez borderu.
- **Ghost / Icon:** bez vlastného fillu, `text-secondary` → `text-primary` na hover.
- **Hover/Active:** len `opacity` (nikdy color/background transition) — `transition-colors` by porušil animation
  rule nižšie.
- **Focus:** `ring-2` v `--focus-ring` farbe s `ring-offset-2` (offset nutný na primary variante, lebo fill IS
  `--focus-ring`).

### Cards / Panels (`GlassCard`, `GlassPanel`)
- **Corner Style:** `--radius-glass` (22px).
- **Background:** `glass` úroveň (alfa 0.52), `glass-strong` pre `GlassPanel` level="strong".
- **Shadow Strategy:** žiadny — pozri Elevation & Depth.
- **Border:** žiadny.
- **Internal Padding:** 20px (`GlassCard`), 16px (`GlassPanel`).

### Inputs / Fields (`GlassInput`, `GlassSelect`)
- **Style:** `glass-subtle` fill + hairline border (`white/10` — jediná výnimka z Flat Glass Rule, pozri Elevation).
- **Focus:** `ring-2` v `--focus-ring` farbe.
- **Placeholder:** `text-muted`.

### Badges (`GlassBadge`)
- **Style:** `glass-strong` (neutral) alebo `glass-solid` (farebné tóny) fill + farebný border (`positive/35`,
  atď.) — nikdy fill tónovaný vlastnou farbou textu (The Same-Hue-On-Itself Trap, pozri Colors).

### Navigation (`Sidebar`, `BottomNav`, `CommandPalette`)
- Sidebar, aktívna položka: plný `--accent` fill + `--accent-foreground` text. Neaktívna: `text-secondary` →
  `text-primary` na hover.
- BottomNav a „Viac", aktívna položka: `accent/15` fill, ikona v akcente, **štítok biely** — akcentový text 11 px
  meral 3,26 : 1 (axe, F7 blok A) a vlastný akcent má sľúbených len 3 : 1.

### Tabs vs. segmented control (`GlassTabs`, `GlassSegmented`)
- `GlassTabs` len keď prepína panely (`GlassTabsContent`) — inak Radix `aria-controls` ukazuje do prázdna.
- `GlassSegmented` (Radix ToggleGroup, rovnaký vzhľad): výber jednej možnosti, ktorý mení obsah jednej oblasti
  (zobrazenie kalendára, obdobie návyku 7/30/90).

### Riadky so sekundárnymi akciami (transakcie)
- Celý riadok je jedno tlačidlo (natiahnuté cez `after:inset-0`), otvára úpravu — na telefóne sheet
  (`ResponsiveFormOverlay`), v ňom „Zopakovať dnes" a „Zmazať" (dvojklik `ConfirmButton`). Na zariadení s myšou sa
  tie isté akcie ukážu aj v riadku na hover/focus (`[@media(hover:hover)]`). Žiadne mazanie na jedno ťuknutie.

### Dotykové plochy (`touch-target`)
- Utilita v `globals.css`: na dotykovej obrazovke (`pointer: coarse`) zväčší plochu ovládača neviditeľným `::after`
  na aspoň 44 × 44 px; vzhľad ani myš sa nemenia. Na `GlassButton variant="icon"`, pod-navigácii Financií,
  vyhľadávaní v hlavičke, prepínači miest počasia a prepínačoch v Nastaveniach.

## Do's and Don'ts

### Do:
- **Do** animovať len `transform`/`opacity` ([[motion]] pre komponenty, page transitions a layout animácie,
  [[gsap]] pre budúci video crossfade a komplexné sekvencie).
- **Do** rešpektovať `prefers-reduced-motion`, `prefers-reduced-transparency` (fallback `glass-solid`) a
  `prefers-contrast: more` (nepriehľadnejší fill).
- **Do** overiť kontrast proti **reálne vyrenderovanému** najjasnejšiemu bodu (video frame cez `ffmpeg` extrakcia,
  alebo gradient blob prekryv) — nie odhadom.
- **Do** neveriť mechanickému kontrastnému detektoru na `backdrop-filter` plochách bez priameho overenia
  (screenshot + pixel sample) — nevidí cez `backdrop-filter` na `position:fixed/absolute` pozadie a potichu
  predpokladá biele pozadie, čo dáva falošné "low-contrast" nálezy na správne implementovanom tmavom skle.
- **Do** držať sklo pod podlahou (`GLASS_CEILING`): vlastné pozadia cez `min_scrim_pct`, vstavané video cez
  `BUILT_IN_SCRIM_PCT` = 75 % (prísne meranie každého snímku, F7 blok A). axe e2e meria kontrast proti tomuto
  najhoršiemu prípadu (`e2e/a11y.spec.ts`).

### Don't:
- **Don't** vnárať blur do blur (sklenená plocha priamo na inej blurovanej ploche).
- **Don't** miešať [[motion]] a [[gsap]] na jednom elemente.
- **Don't** písať `backdrop-blur` ad-hoc mimo `components/glass/*`.
- **Don't** animovať iné CSS vlastnosti než `transform`/`opacity` (žiadne animácie `blur`, `width`, `height`,
  `color`/`background` priamo).
- **Don't** pridávať border/gradient hranu/shadow na kartu, panel, dialóg alebo tlačidlo — len `GlassInput`/
  `GlassSelectTrigger` majú funkčnú výnimku (pozri Elevation & Depth) a od F7 (blok L) aj `GlassButton
  variant="backdrop"`: sekundárna akcia stojaca priamo na pozadí (hlavička stránky, nie v karte) má plnú výplň
  `--glass-solid-bg` + hairline `white/15`, aby jej tvar bolo vidno aj nad svetlou fotkou. Kontrast nesie text
  (biela na tejto výplni ≥ 12 : 1 nad akýmkoľvek snímkom); obrys tlačidla s textom WCAG 1.4.11 nevyžaduje.
- **Don't** tónovať pozadie badge/komponentu farbou jeho vlastného textu (pozri The Same-Hue-On-Itself Trap).
