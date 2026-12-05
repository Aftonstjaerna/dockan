# Dockan

Dock och menyrad för Windows 11 (Electron + koffi). Se `LÄSMIG.txt` för användning.

## Bygga
```
npm install
npm install --force --no-save @koromix/koffi-win32-x64@3.3.8   # vid bygge från Linux/Mac
npm run bygg-tray && npm run bygg-helper                         # kräver python3 -m ziglang
npm run bygg
```
Provkör i demoläge på Linux: `npx electron . --no-sandbox`.
