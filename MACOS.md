# Dockan på macOS (Apple Silicon / ARM64)

Dockan har stöd för macOS på Apple Silicon (`darwin` / `arm64`) genom plattformslagret [src/mac.js](src/mac.js) och den inbyggda Swift-hjälparen [native/mac/dockan-mac.swift](native/mac/dockan-mac.swift).

## Förutsättningar

- macOS 13 (Ventura) eller senare på Apple Silicon (M1/M2/M3/M4)
- Node.js 22 eller senare
- Xcode Command Line Tools (ger `swiftc` för att kompilera hjälparen):
  ```sh
  xcode-select --install
  ```

## Bygga den inbyggda hjälparen

Kompilera Swift-hjälparen till `src/bin/dockan-mac`:

```sh
mkdir -p src/bin
swiftc -O native/mac/dockan-mac.swift -o src/bin/dockan-mac
```

> **Obs:** Om `src/bin/dockan-mac` saknas faller `src/mac.js` automatiskt tillbaka på `osascript` (JXA/AppleScript) och Node.js, men den kompilerade Swift-binären är betydligt snabbare och ger fullt stöd för fönsterhantering och papperskorgen.

## Köra och paketera

1. Installera beroenden:
   ```sh
   npm install
   ```
2. Bygg Swift-hjälparen:
   ```sh
   npm run bygg-mac-helper
   ```
3. Starta i utvecklingsläge:
   ```sh
   npm start
   ```
4. Paketera `.app`-paket för Apple Silicon (`arm64`):
   ```sh
   npm run bygg-mac
   ```
   Den färdiga appen hamnar i `dist/Dockan-darwin-arm64/Dockan.app`.

## Behörigheter i macOS

För att Dockan ska kunna styra andra programs fönster krävs behörighet i macOS:

1. **Hjälpmedel (Accessibility)** *(krävs för fönsterkontroll)*
   - Öppna **Systeminställningar → Integritet och säkerhet → Hjälpmedel**.
   - Lägg till och aktivera **Dockan.app** (eller **Terminal**/**Electron** vid körning från källkod).
   - Krävs för att aktivera, minimera, stänga fönster, läsa fönstertitlar via `AXUIElement` samt skicka tangentbordsgenvägar och mediaknappar.

2. **Skärminspelning (Screen Recording)** *(valfritt)*
   - Öppna **Systeminställningar → Integritet och säkerhet → Skärminspelning**.
   - Ger `CGWindowListCopyWindowInfo` rätt att läsa fönstertitlar även från appar som inte exponerar titeln via Hjälpmedel. Utan denna behörighet visas appens namn som reservtitel.

3. **Automatisering (Automation)** *(frågas automatiskt vid behov)*
   - Krävs när Dockan tömmer papperskorgen via Finder, utför avstängning/omstart/utloggning via System Events eller hämtar uppspelad låt från Apple Music/Spotify.

## Anteckningar om överläggsfönster på macOS

- Överläggsfönstret använder `type: 'panel'` (eller `setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })`) och `setAlwaysOnTop(true, 'floating')` så att dockan ligger över vanliga fönster på alla skrivbord.
- `app.dock.hide()` döljer Dockans egen ikon i macOS inbyggda Dock när programmet körs som bakgrundsöverlägg.
- Funktionen **Dölj aktivitetsfältet** styr automatisk döljning av macOS inbyggda Dock (`CoreDockSetAutoHideEnabled`).
