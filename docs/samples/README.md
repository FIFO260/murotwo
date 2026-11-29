# Vzorové výpisy z bánk

Adaptery importu sa píšu podľa **reálneho** exportu, ale do gitu ide len **syntetická** kópia formátu.

```
samples/
  private/       ← gitignorované, NIKDY sa necommituje
    csob/        ← sem skopíruj reálny export z Moja ČSOB (bez úprav)
```

## Pravidlá

- **Reálny export sa nikdy necommituje — ani „anonymizovaný".** Sumy, dátumy a protistrany spolu identifikujú
  človeka aj po nahradení mien. Patrí len do `private/` (je v `.gitignore`).
- Súbor **neupravuj**: hlavička, oddeľovač, kódovanie, formát dátumu a desatinnej čiarky musia ostať pôvodné —
  podľa nich sa píše adapter.
- Ideálne aspoň 20–30 riadkov rôznych typov (platba kartou, prevod, príjem, poplatok, inkaso, trvalý príkaz).
  Ak banka ponúka viac formátov (CSV, XML/camt.053, XLS), daj každý.
- V gite je len **syntetická fixture** (`lib/finance/import/__fixtures__/`): rovnaký formát, okrajové prípady,
  vymyslené dáta. Generuje ju skript, ktorý reálny súbor nečíta.

## Kontroly

- Pred skopírovaním: `git check-ignore -v docs/samples/private/csob/<súbor>` musí vypísať pravidlo z `.gitignore`.
- `npm test` — `lib/finance/import/private-samples.test.ts` zlyhá, ak je čokoľvek v `private/` trackované alebo
  ak pravidlo v `.gitignore` chýba.
- `gitleaks git` — pravidlo `private-bank-export` v `.gitleaks.toml` nahlási súbor z `private/` kdekoľvek v histórii.
