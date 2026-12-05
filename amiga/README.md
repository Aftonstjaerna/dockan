# Dockan 2.0 för AmigaOS 3.x (68080 / Vampire V4)

En snabb, inhemsk (native) Amiga C-version av **Dockan**, byggd för **Apollo Vampire V4 (68080)** med valfri **Maggie 3D**-hårdvaruacceleration och full kompatibilitet med **Workbench 3.1, 3.2 och 3.9** samt **WinUAE / 68020–68060**.

> **OBS:** Koden är skriven enligt AmigaOS 3.x NDK-standard, men är **ännu inte testad på riktig Vampire V4-hårdvara** eller kompilerad i en lokal Amiga-miljö — den är redo för kompilering och testning på din Vampire eller i WinUAE!

---

## Funktioner

- **Ramlös docka längst ned på Workbench-skärmen** med ikoner, hover-förstoring, aktiv-indikator och ikonnamn vid hover.
- **Klocka, datum, fritt Chip/Fast-RAM samt CPU/Vampire-info** direkt i dockans högra widget.
- **6 inbyggda teman** (bytbara via högerklicksmenyn eller `PROGDIR:Dockan.prefs`):
  - `wb31` — Workbench 3.1 klassiskt grå/blå
  - `wb32` — Workbench 3.2 modern skiffer
  - `os39` — AmigaOS 3.9 Glow
  - `magicwb` — MagicWB 8-färgerspalett
  - `aqua` — Mac OS X Aqua
  - `glass` — Mörkt glas
- **Vänsterklick på ikon:** Startar programmet eller öppnar lådan (`OpenWorkbenchObjectA` på WB 3.2/3.9, asynkron `SystemTagList` på WB 3.1).
- **Högerklicksmeny (GadTools):**
  - **Launch** — Starta programmet
  - **Information...** — Visar sökväg, ikontyp (`Tool`/`Drawer`/`Project`), filstorlek, stackstorlek, inbäddad `$VER:`-sträng och `ToolTypes`
  - **Pin / Unpin** — Fäst eller lossa ikonen i dockan
  - **Remove** — Ta bort ikonen från dockan
- **Dra och släpp (`AppWindow`):** Släpp valfri Workbench-ikon direkt på dockan för att fästa den och spara i `PROGDIR:Dockan.prefs`.
- **Noll busy-waiting:** Händelseloopen använder `Wait()` på fönstrets `UserPort`, `AppWindow`-porten och `Ctrl-C`.

---

## Skillnader mellan Workbench 3.1, 3.2 och 3.9

Dockan känner automatiskt av OS- och biblioteksversioner vid start (`SysBase->LibNode.lib_Version`, `icon.library`, `workbench.library`, `cybergraphics.library`):

| Funktion | Workbench 3.1 (v39/v40) | Workbench 3.9 (v44/v45) | Workbench 3.2 (v47+) |
| :--- | :--- | :--- | :--- |
| **Ikonrendering** | `GetDiskObjectNew` + planar `DrawImage` | `GetIconTagList` + GlowIcons (`DrawIconStateA`) | `GetIconTagList` + `DrawIconStateA` (RTG/planar) |
| **Programstart** | `SystemTagList` (`SYS_Asynch`) med `NIL:` | `OpenWorkbenchObjectA` | `OpenWorkbenchObjectA` |
| **Skärm / Färger** | OCS/ECS/AGA via `ObtainBestPenA` | AGA / Picasso96 / CyberGraphX | AGA / SAGA / Picasso96 / CyberGraphX |

---

## Apollo Vampire V4 & Maggie 3D

I `src/maggie.c` detekteras Vampire V4 och Maggie 3D **säkert** utan att röra råa hårdvaruregister på vanliga Amigor eller i WinUAE:
1. Kontrollerar `SysBase->AttnFlags` för `AFB_68080`, `vampire.resource`, `FindResident("Vampire")` samt `apollo.library`.
2. Försöker öppna `maggie.library` om `maggie3d=1` är aktiverat i inställningarna.
3. När `maggie.library` är aktiv (och kompilerad med `MAGGIE_SDK=1`) används Maggie 3D för hårdvaruaccelererad bakgrund och hover-effekter. Utan Vampire/Maggie faller Dockan automatiskt tillbaka till snabb rendering via `graphics.library` / RTG.

---

## Konfiguration (`PROGDIR:Dockan.prefs`)

Lägg `Dockan.prefs` i samma katalog som `Dockan`-binären:

```ini
theme=wb32
icon_size=40
hover_zoom=8
bottom_margin=6
maggie3d=1
show_clock=1
show_sysinfo=1
show_labels=1

item=SYS:System/Shell
item=SYS:Prefs
item=SYS:Utilities/MultiView
item=SYS:Tools/Calculator
```

---

## Kompilering

### 1. Med `m68k-amigaos-gcc` (bebbo/amiga-gcc)

```bash
cd amiga
make                  # Använder -m68080 om stöds, annars -m68060
make CPU=68020        # För bredare 68k-kompatibilitet (WinUAE / A1200)
make MAGGIE_SDK=1     # Om Maggie 3D SDK-headers finns installerade
```

### 2. Med Docker (`amigadev/crosstools:m68k-amigaos`)

```bash
cd amiga
./build-docker.sh
```

### 3. Med VBCC (`vc`)

```bash
cd amiga
make vbcc
```

Den färdiga Amiga-binären heter `amiga/Dockan` och innehåller versionssträngen:
`$VER: Dockan 2.0 (05.12.2026) Amiga 68080/V4`
