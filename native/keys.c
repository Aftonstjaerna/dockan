/* dockan-helper: tre små saker som kräver Windows egna funktioner.
 *
 *   dockan-helper run [keys] [net] [events]   Windows-tangenten, nätverk och/eller fönsterhändelser
 *   dockan-helper icon <sökväg>      ikonen för t.ex. en butiksapp, som base64
 *
 * Tangentbordet: programmet reagerar BARA på om Windows-tangenten trycks ensam.
 * Inga andra tangenter sparas eller skickas vidare till Dockan.
 * Ut (stdout): en JSON-rad per händelse. In (stdin): "winkey 0|1" eller "quit".
 */
#define WIN32_LEAN_AND_MEAN
#ifndef UNICODE
#define UNICODE
#define _UNICODE
#endif
#define COBJMACROS
#include <winsock2.h>
#include <ws2ipdef.h>
#include <windows.h>
#include <iphlpapi.h>
#include <netioapi.h>
#include <initguid.h>
#include <shlobj.h>
#include <shobjidl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define OWN_INPUT 0x444F434B /* märker de tangenttryck vi själva skickar */
#define MASK_KEY 0xE8        /* oanvänd tangentkod: gör att Start-menyn inte öppnas */

/* ---------- utskrift i egen tråd, så att tangentbordet aldrig kan hänga sig ---------- */
typedef struct Line { struct Line *next; char text[1]; } Line;
static Line *first, *last;
static CRITICAL_SECTION lock;
static HANDLE pending;
static void output(const char *text) {
    Line *l = malloc(sizeof *l + strlen(text));
    if (!l) return;
    l->next = NULL;
    strcpy(l->text, text);
    EnterCriticalSection(&lock);
    if (last) last->next = l; else first = l;
    last = l;
    LeaveCriticalSection(&lock);
    SetEvent(pending);
}
static DWORD WINAPI writeOutput(LPVOID unused) {
    (void)unused;
    for (;;) {
        WaitForSingleObject(pending, INFINITE);
        for (;;) {
            EnterCriticalSection(&lock);
            Line *l = first;
            if (l) { first = l->next; if (!first) last = NULL; }
            LeaveCriticalSection(&lock);
            if (!l) break;
            fputs(l->text, stdout);
            fflush(stdout);
            free(l);
        }
    }
}

/* ---------- Windows-tangenten ---------- */
static volatile LONG winEnabled = 1;
static int held, alone, escHeld;
static DWORD lastDown;

static void key(INPUT *in, WORD vk, DWORD flags) {
    memset(in, 0, sizeof *in);
    in->type = INPUT_KEYBOARD;
    in->ki.wVk = vk;
    in->ki.dwFlags = flags;
    in->ki.dwExtraInfo = OWN_INPUT;
}

static LRESULT CALLBACK keyboardHook(int code, WPARAM wp, LPARAM lp) {
    if (code == HC_ACTION) {
        const KBDLLHOOKSTRUCT *k = (const KBDLLHOOKSTRUCT *)lp;
        if (k->dwExtraInfo != OWN_INPUT) {
            int down = wp == WM_KEYDOWN || wp == WM_SYSKEYDOWN;
            if (k->vkCode == VK_LWIN || k->vkCode == VK_RWIN) {
                if (down) {
                    /* en upprepning kommer tätt; efter en längre paus är det ett nytt tryck */
                    if (!held || k->time - lastDown > 1000)
                        alone = !((GetAsyncKeyState(VK_CONTROL) | GetAsyncKeyState(VK_SHIFT) | GetAsyncKeyState(VK_MENU)) & 0x8000);
                    held = 1;
                    lastDown = k->time;
                } else {
                    int open = held && alone && winEnabled;
                    held = alone = 0;
                    if (open) {
                        INPUT in[3];
                        key(&in[0], MASK_KEY, 0);
                        key(&in[1], MASK_KEY, KEYEVENTF_KEYUP);
                        key(&in[2], (WORD)k->vkCode, KEYEVENTF_KEYUP | KEYEVENTF_EXTENDEDKEY);
                        if (SendInput(3, in, sizeof(INPUT)) == 3) {
                            AllowSetForegroundWindow(ASFW_ANY); /* så att Dockan får ta fokus */
                            output("{\"type\":\"win\"}\n");
                            return 1; /* vi har själva släppt tangenten */
                        }
                    }
                }
            } else if (k->vkCode == VK_ESCAPE && winEnabled &&
                       (escHeld || ((GetAsyncKeyState(VK_CONTROL) & 0x8000) && !(GetAsyncKeyState(VK_SHIFT) & 0x8000) && !(GetAsyncKeyState(VK_MENU) & 0x8000)))) {
                /* Ctrl+Esc öppnar annars Windows startmeny: Appbiblioteket tar över */
                if (down && !escHeld) { escHeld = 1; AllowSetForegroundWindow(ASFW_ANY); output("{\"type\":\"win\"}\n"); }
                if (!down) escHeld = 0;
                return 1;
            } else if (down) {
                alone = 0; /* t.ex. Win+E: Windows sköter det som vanligt */
            }
        }
    }
    return CallNextHookEx(NULL, code, wp, lp);
}

static LRESULT CALLBACK mouseHook(int code, WPARAM wp, LPARAM lp) {
    if (code == HC_ACTION && held && (wp == WM_LBUTTONDOWN || wp == WM_RBUTTONDOWN || wp == WM_MBUTTONDOWN || wp == WM_MOUSEWHEEL))
        alone = 0;
    return CallNextHookEx(NULL, code, wp, lp);
}

/* ---------- fönsterhändelser (SetWinEventHook) ---------- */
static UINT_PTR winEventTimerId = 0;
static void CALLBACK winEventTimer(HWND hwnd, UINT msg, UINT_PTR id, DWORD time) {
    (void)hwnd; (void)msg; (void)time;
    KillTimer(NULL, id);
    winEventTimerId = 0;
    output("{\"type\":\"win_event\"}\n");
}
static void CALLBACK winEventProc(HWINEVENTHOOK hook, DWORD event, HWND hwnd, LONG idObject, LONG idChild, DWORD thread, DWORD time) {
    (void)hook; (void)thread; (void)time;
    if (!hwnd || idObject != OBJID_WINDOW || idChild != CHILDID_SELF) return;
    if (!winEventTimerId) {
        UINT delay = (event == EVENT_SYSTEM_FOREGROUND) ? 25 : 80;
        winEventTimerId = SetTimer(NULL, 0, delay, winEventTimer);
    }
}

/* ---------- nätverkstrafik ---------- */
static void jsonText(char *out, const WCHAR *w) {
    char utf[800];
    int n = WideCharToMultiByte(CP_UTF8, 0, w, -1, utf, sizeof utf - 1, NULL, NULL);
    utf[n > 0 ? n - 1 : 0] = 0;
    out += strlen(out);
    *out++ = '"';
    for (const char *s = utf; *s; s++) {
        if (*s == '"' || *s == '\\') *out++ = '\\';
        if ((unsigned char)*s >= 32) *out++ = *s;
    }
    *out++ = '"';
    *out = 0;
}

static DWORD WINAPI watchNetwork(LPVOID unused) {
    (void)unused;
    for (;;) {
        MIB_IF_TABLE2 *t = NULL;
        if (GetIfTable2(&t) == NO_ERROR) {
            int hardware = 0;
            for (ULONG i = 0; i < t->NumEntries; i++)
                if (t->Table[i].InterfaceAndOperStatusFlags.HardwareInterface) hardware = 1;
            ULONG64 rx = 0, tx = 0, best = 0, speed = 0;
            const MIB_IF_ROW2 *main = NULL;
            for (ULONG i = 0; i < t->NumEntries; i++) {
                const MIB_IF_ROW2 *r = &t->Table[i];
                if (r->Type == IF_TYPE_SOFTWARE_LOOPBACK || r->InterfaceAndOperStatusFlags.FilterInterface) continue;
                /* bara riktiga nätverkskort, annars räknas VPN och virtuella kort dubbelt */
                if (hardware && !r->InterfaceAndOperStatusFlags.HardwareInterface) continue;
                if (r->OperStatus != IfOperStatusUp) continue;
                rx += r->InOctets;
                tx += r->OutOctets;
                if (!main || r->InOctets + r->OutOctets > best) { main = r; best = r->InOctets + r->OutOctets; speed = r->ReceiveLinkSpeed; }
            }
            char line[2000];
            sprintf(line, "{\"type\":\"net\",\"rx\":%llu,\"tx\":%llu,\"speed\":%llu,\"kind\":\"%s\",\"name\":", (unsigned long long)rx,
                    (unsigned long long)tx, (unsigned long long)speed,
                    !main ? "none" : main->Type == IF_TYPE_IEEE80211 ? "wifi" : "cable");
            jsonText(line, main ? main->Alias : L"");
            strcat(line, "}\n");
            output(line);
            FreeMibTable(t);
        }
        Sleep(1000);
    }
}

/* ---------- ikoner ---------- */
static int printIcon(const WCHAR *path) {
    IShellItemImageFactory *factory = NULL;
    if (FAILED(CoInitialize(NULL))) return 1;
    if (FAILED(SHCreateItemFromParsingName(path, NULL, &IID_IShellItemImageFactory, (void **)&factory))) return 2;
    SIZE size = {96, 96};
    HBITMAP bmp = NULL;
    if (FAILED(IShellItemImageFactory_GetImage(factory, size, SIIGBF_ICONONLY, &bmp))) return 3;
    BITMAP info;
    if (!GetObjectW(bmp, sizeof info, &info)) return 4;
    int wide = info.bmWidth, high = info.bmHeight < 0 ? -info.bmHeight : info.bmHeight;
    if (wide < 1 || high < 1 || wide > 256 || high > 256) return 5;
    BITMAPINFO bi = {0};
    bi.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
    bi.bmiHeader.biWidth = wide;
    bi.bmiHeader.biHeight = -high;
    bi.bmiHeader.biPlanes = 1;
    bi.bmiHeader.biBitCount = 32;
    static unsigned char px[256 * 256 * 4];
    HDC dc = GetDC(NULL);
    int lines = GetDIBits(dc, bmp, 0, high, px, &bi, DIB_RGB_COLORS);
    ReleaseDC(NULL, dc);
    DeleteObject(bmp);
    if (lines != high) return 6;
    int bytes = wide * high * 4, alpha = 0;
    for (int i = 3; i < bytes; i += 4) if (px[i]) { alpha = 1; break; }
    if (!alpha) for (int i = 3; i < bytes; i += 4) px[i] = 255;
    static const char t[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    printf("%d %d ", wide, high);
    for (int i = 0; i < bytes; i += 3) {
        unsigned v = px[i] << 16 | (i + 1 < bytes ? px[i + 1] << 8 : 0) | (i + 2 < bytes ? px[i + 2] : 0);
        putchar(t[v >> 18]); putchar(t[(v >> 12) & 63]);
        putchar(i + 1 < bytes ? t[(v >> 6) & 63] : '='); putchar(i + 2 < bytes ? t[v & 63] : '=');
    }
    return 0;
}

static DWORD mainThread;
static DWORD WINAPI readInput(LPVOID unused) {
    (void)unused;
    char line[64];
    while (fgets(line, sizeof line, stdin)) {
        if (!strncmp(line, "winkey ", 7)) InterlockedExchange(&winEnabled, line[7] == '1');
        else if (!strncmp(line, "quit", 4)) break;
    }
    PostThreadMessageW(mainThread, WM_QUIT, 0, 0); /* Dockan har stängts */
    return 0;
}

int wmain(int argc, wchar_t **argv) {
    if (argc == 3 && !wcscmp(argv[1], L"icon")) return printIcon(argv[2]);
    if (argc < 2 || wcscmp(argv[1], L"run")) return 1;
    int keys = 0, net = 0, events = 0;
    for (int i = 2; i < argc; i++) {
        if (!wcscmp(argv[i], L"keys")) keys = 1;
        if (!wcscmp(argv[i], L"net")) net = 1;
        if (!wcscmp(argv[i], L"events")) events = 1;
    }
    InitializeCriticalSection(&lock);
    pending = CreateEventW(NULL, FALSE, FALSE, NULL);
    CreateThread(NULL, 0, writeOutput, NULL, 0, NULL);
    mainThread = GetCurrentThreadId();
    MSG m;
    PeekMessageW(&m, NULL, WM_USER, WM_USER, PM_NOREMOVE); /* skapar meddelandekön */
    SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_HIGHEST);
    HHOOK kb = NULL, mouse = NULL;
    if (keys) {
        kb = SetWindowsHookExW(WH_KEYBOARD_LL, keyboardHook, GetModuleHandleW(NULL), 0);
        mouse = SetWindowsHookExW(WH_MOUSE_LL, mouseHook, GetModuleHandleW(NULL), 0);
        if (!kb) output("{\"type\":\"error\",\"what\":\"keys\"}\n");
    }
    if (net) CreateThread(NULL, 0, watchNetwork, NULL, 0, NULL);
    HWINEVENTHOOK hEv1 = NULL, hEv2 = NULL, hEv3 = NULL;
    if (events) {
        DWORD flags = WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS;
        hEv1 = SetWinEventHook(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND, NULL, winEventProc, 0, 0, flags);
        hEv2 = SetWinEventHook(EVENT_SYSTEM_MINIMIZESTART, EVENT_SYSTEM_MINIMIZEEND, NULL, winEventProc, 0, 0, flags);
        hEv3 = SetWinEventHook(EVENT_OBJECT_CREATE, EVENT_OBJECT_NAMECHANGE, NULL, winEventProc, 0, 0, flags);
        if (!hEv1 || !hEv2 || !hEv3) output("{\"type\":\"error\",\"what\":\"events\"}\n");
    }
    CreateThread(NULL, 0, readInput, NULL, 0, NULL);
    output("{\"type\":\"ready\"}\n");
    while (GetMessageW(&m, NULL, 0, 0) > 0) { TranslateMessage(&m); DispatchMessageW(&m); }
    if (hEv1) UnhookWinEvent(hEv1);
    if (hEv2) UnhookWinEvent(hEv2);
    if (hEv3) UnhookWinEvent(hEv3);
    if (kb) UnhookWindowsHookEx(kb);
    if (mouse) UnhookWindowsHookEx(mouse);
    return 0;
}
