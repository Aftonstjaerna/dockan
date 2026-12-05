/* dockan-tray: visar programmens ikoner från Windows meddelandefält.
 *
 * Programmen skickar sina ikoner med Shell_NotifyIcon till fönstret med klassen
 * "Shell_TrayWnd". Vi skapar ett eget osynligt fönster med samma klass överst,
 * läser av varje meddelande och skickar det oförändrat vidare till det riktiga
 * aktivitetsfältet, så att Windows fortsätter fungera som vanligt.
 *
 * Ut (stdout): en JSON-rad per händelse.   In (stdin): "click <nr> <knapp>" eller "quit".
 */
#define WIN32_LEAN_AND_MEAN
#define UNICODE
#define _UNICODE
#include <windows.h>
#include <shellapi.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Formatet på meddelandet: alla handtag är 32 bitar även på 64-bitars Windows */
#pragma pack(push, 4)
typedef struct {
    DWORD cbSize, hWnd, uID, uFlags, uCallbackMessage, hIcon;
    WCHAR szTip[128];
    DWORD dwState, dwStateMask;
    WCHAR szInfo[256];
    DWORD uVersion;
    WCHAR szInfoTitle[64];
    DWORD dwInfoFlags;
    GUID guidItem;
    DWORD hBalloonIcon;
} NID32;
typedef struct { DWORD signature, message; NID32 nid; } TRAYDATA;
#pragma pack(pop)

#define MAX_ICONS 128
#define ICON_PX 32
typedef struct {
    int used, nr, hidden, hasGuid;
    HWND hwnd;
    UINT uid, callback, version;
    GUID guid;
    DWORD pid;
    WCHAR tip[128];
    char exe[1024];
    char *pixels; /* base64, BGRA 32x32 */
} Icon;

static Icon icons[MAX_ICONS];
static int nextNr = 1;
static HWND self, selfNotify;
#define WM_COMMAND_LINE (WM_APP + 1)

static const char *shellName = "explorer.exe"; /* kan bytas vid test */
static void exePath(DWORD pid, char *out, int size);

/* Det riktiga aktivitetsfältet är det som ägs av Utforskaren */
static HWND realTray(void) {
    static HWND cached;
    if (cached && IsWindow(cached)) return cached;
    cached = NULL;
    HWND h = NULL;
    while ((h = FindWindowExW(NULL, h, L"Shell_TrayWnd", NULL)) != NULL) {
        if (h == self) continue;
        DWORD pid = 0; char path[1024];
        GetWindowThreadProcessId(h, &pid);
        exePath(pid, path, sizeof path);
        const char *name = strrchr(path, '\\');
        if (name && _stricmp(name + 1, shellName) == 0) return cached = h;
    }
    return NULL;
}

/* Raderna skrivs av en egen tråd. Annars kan vi fastna mot Dockan, som själv kan stå och vänta på
 * svar från vårt fönster när den skickar sin egen ikon. */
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

static void jsonString(char *out, const char *s) {
    out += strlen(out);
    *out++ = '"';
    for (; *s; s++) {
        unsigned char c = (unsigned char)*s;
        if (c == '"' || c == '\\') { *out++ = '\\'; *out++ = c; }
        else if (c < 32) out += sprintf(out, "\\u%04x", c);
        else *out++ = c;
    }
    *out++ = '"';
    *out = 0;
}

static void toUtf8(const WCHAR *w, int max, char *out, int size) {
    int len = 0;
    while (len < max && w[len]) len++;
    int n = len ? WideCharToMultiByte(CP_UTF8, 0, w, len, out, size - 1, NULL, NULL) : 0;
    out[n] = 0;
}

static void emit(const Icon *i) {
    char tip[512], guid[33] = "";
    static char line[24000];
    toUtf8(i->tip, 128, tip, sizeof tip);
    if (i->hasGuid) {
        const unsigned char *g = (const unsigned char *)&i->guid;
        for (int k = 0; k < 16; k++) sprintf(guid + k * 2, "%02x", g[k]);
    }
    sprintf(line, "{\"type\":\"icon\",\"nr\":%d,\"uid\":%u,\"pid\":%lu,\"hidden\":%s,\"guid\":\"%s\",\"tip\":",
            i->nr, i->uid, (unsigned long)i->pid, i->hidden ? "true" : "false", guid);
    jsonString(line, tip);
    strcat(line, ",\"exe\":");
    jsonString(line, i->exe);
    sprintf(line + strlen(line), ",\"pixels\":\"%s\"}\n", i->pixels ? i->pixels : "");
    output(line);
}

static void removeIcon(Icon *i) {
    char line[64];
    sprintf(line, "{\"type\":\"remove\",\"nr\":%d}\n", i->nr);
    output(line);
    free(i->pixels);
    memset(i, 0, sizeof *i);
}

static char *base64(const unsigned char *d, int n) {
    static const char t[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    char *out = malloc((size_t)(n + 2) / 3 * 4 + 1), *p = out;
    if (!out) return NULL;
    for (int i = 0; i < n; i += 3) {
        unsigned v = d[i] << 16 | (i + 1 < n ? d[i + 1] << 8 : 0) | (i + 2 < n ? d[i + 2] : 0);
        *p++ = t[v >> 18]; *p++ = t[(v >> 12) & 63];
        *p++ = i + 1 < n ? t[(v >> 6) & 63] : '=';
        *p++ = i + 2 < n ? t[v & 63] : '=';
    }
    *p = 0;
    return out;
}

/* Ritar ikonen direkt, programmet kan ta bort den så fort anropet är klart */
static char *renderIcon(HICON icon) {
    HICON copy = CopyIcon(icon);
    if (!copy) return NULL;
    BITMAPINFO bi = {0};
    bi.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
    bi.bmiHeader.biWidth = ICON_PX;
    bi.bmiHeader.biHeight = -ICON_PX;
    bi.bmiHeader.biPlanes = 1;
    bi.bmiHeader.biBitCount = 32;
    unsigned char *bits = NULL;
    char *result = NULL;
    HDC dc = CreateCompatibleDC(NULL);
    HBITMAP bmp = CreateDIBSection(dc, &bi, DIB_RGB_COLORS, (void **)&bits, NULL, 0);
    if (dc && bmp) {
        HGDIOBJ old = SelectObject(dc, bmp);
        const int bytes = ICON_PX * ICON_PX * 4;
        memset(bits, 0, bytes);
        DrawIconEx(dc, 0, 0, copy, ICON_PX, ICON_PX, 0, NULL, DI_NORMAL);
        GdiFlush();
        int alpha = 0;
        for (int i = 3; i < bytes; i += 4) if (bits[i]) { alpha = 1; break; }
        if (!alpha) { /* gammal ikon utan genomskinlighet: använd masken */
            unsigned char *color = malloc(bytes);
            if (color) {
                memcpy(color, bits, bytes);
                memset(bits, 0xFF, bytes);
                DrawIconEx(dc, 0, 0, copy, ICON_PX, ICON_PX, 0, NULL, DI_MASK);
                GdiFlush();
                for (int i = 0; i < bytes; i += 4) {
                    if (bits[i] < 128) { color[i + 3] = 255; }
                    else { color[i] = color[i + 1] = color[i + 2] = color[i + 3] = 0; }
                }
                memcpy(bits, color, bytes);
                free(color);
            }
        }
        result = base64(bits, bytes);
        SelectObject(dc, old);
    }
    if (bmp) DeleteObject(bmp);
    if (dc) DeleteDC(dc);
    DestroyIcon(copy);
    return result;
}

static void exePath(DWORD pid, char *out, int size) {
    out[0] = 0;
    HANDLE p = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
    if (!p) return;
    WCHAR w[520]; DWORD n = 520;
    if (QueryFullProcessImageNameW(p, 0, w, &n)) toUtf8(w, (int)n, out, size);
    CloseHandle(p);
}

static Icon *findIcon(const NID32 *n) {
    int byGuid = (n->uFlags & NIF_GUID) != 0;
    HWND h = (HWND)(LONG_PTR)(LONG)n->hWnd;
    for (int k = 0; k < MAX_ICONS; k++) {
        Icon *i = &icons[k];
        if (!i->used) continue;
        if (byGuid && i->hasGuid && IsEqualGUID(&i->guid, &n->guidItem)) return i;
        if (i->hwnd == h && i->uid == n->uID && (!byGuid || !i->hasGuid)) return i;
    }
    return NULL;
}

static void handleNotify(const TRAYDATA *d, DWORD size) {
    if (size < sizeof(DWORD) * 2 + sizeof(DWORD) * 6) return;
    NID32 n;
    memset(&n, 0, sizeof n);
    DWORD len = size - sizeof(DWORD) * 2;
    if (len > sizeof n) len = sizeof n;
    if (d->nid.cbSize && d->nid.cbSize < len) len = d->nid.cbSize;
    memcpy(&n, &d->nid, len);

    Icon *i = findIcon(&n);
    if (d->message == NIM_DELETE) { if (i) removeIcon(i); return; }
    if (d->message == NIM_SETVERSION) { if (i) i->version = n.uVersion; return; }
    if (d->message != NIM_ADD && d->message != NIM_MODIFY) return;

    int changed = 0;
    if (!i) {
        /* MODIFY för en okänd ikon: den fanns innan vi startade */
        for (int k = 0; k < MAX_ICONS && !i; k++) if (!icons[k].used) i = &icons[k];
        if (!i) return;
        memset(i, 0, sizeof *i);
        i->used = 1;
        i->nr = nextNr++;
        i->hwnd = (HWND)(LONG_PTR)(LONG)n.hWnd;
        i->uid = n.uID;
        GetWindowThreadProcessId(i->hwnd, &i->pid);
        exePath(i->pid, i->exe, sizeof i->exe);
        changed = 1;
    }
    i->hwnd = (HWND)(LONG_PTR)(LONG)n.hWnd;
    if (n.uFlags & NIF_GUID) { i->guid = n.guidItem; i->hasGuid = 1; }
    if ((n.uFlags & NIF_MESSAGE) && i->callback != n.uCallbackMessage) i->callback = n.uCallbackMessage;
    if (n.uFlags & NIF_TIP) {
        if (wcsncmp(i->tip, n.szTip, 127) != 0) { wcsncpy(i->tip, n.szTip, 127); i->tip[127] = 0; changed = 1; }
    }
    if ((n.uFlags & NIF_STATE) && (n.dwStateMask & NIS_HIDDEN)) {
        int hidden = (n.dwState & NIS_HIDDEN) != 0;
        if (hidden != i->hidden) { i->hidden = hidden; changed = 1; }
    }
    if (n.uFlags & NIF_ICON) {
        char *px = n.hIcon ? renderIcon((HICON)(LONG_PTR)(LONG)n.hIcon) : NULL;
        if (px && (!i->pixels || strcmp(px, i->pixels) != 0)) { free(i->pixels); i->pixels = px; changed = 1; }
        else free(px);
    }
    if (changed) emit(i);
}

static void sendEvent(const Icon *i, UINT msg, POINT pt) {
    if (!i->callback) return;
    if (i->version >= 4)
        PostMessageW(i->hwnd, i->callback, MAKEWPARAM(pt.x, pt.y), MAKELPARAM(msg, i->uid));
    else
        PostMessageW(i->hwnd, i->callback, i->uid, msg);
}

static void click(int nr, const char *button) {
    for (int k = 0; k < MAX_ICONS; k++) {
        Icon *i = &icons[k];
        if (!i->used || i->nr != nr) continue;
        if (!IsWindow(i->hwnd)) { removeIcon(i); return; }
        POINT pt;
        GetCursorPos(&pt);
        AllowSetForegroundWindow(i->pid);
        sendEvent(i, WM_MOUSEMOVE, pt);
        if (!strcmp(button, "right")) {
            sendEvent(i, WM_RBUTTONDOWN, pt);
            sendEvent(i, WM_RBUTTONUP, pt);
            if (i->version >= 3) sendEvent(i, WM_CONTEXTMENU, pt);
        } else if (!strcmp(button, "double")) {
            sendEvent(i, WM_LBUTTONDBLCLK, pt);
            sendEvent(i, WM_LBUTTONUP, pt);
        } else {
            sendEvent(i, WM_LBUTTONDOWN, pt);
            sendEvent(i, WM_LBUTTONUP, pt);
            if (i->version >= 3) sendEvent(i, NIN_SELECT, pt);
        }
        return;
    }
}

static LRESULT CALLBACK wndProc(HWND h, UINT msg, WPARAM wp, LPARAM lp) {
    if (msg == WM_COMMAND_LINE) {
        char *line = (char *)lp;
        int nr; char button[16];
        if (sscanf(line, "click %d %15s", &nr, button) == 2) click(nr, button);
        else if (!strncmp(line, "quit", 4)) DestroyWindow(self);
        free(line);
        return 0;
    }
    if (h == self) {
        if (msg == WM_TIMER) {
            /* ligg kvar överst så att programmen hittar oss först */
            SetWindowPos(self, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            static int tick = 0;
            if (++tick % 10 == 0)
                for (int k = 0; k < MAX_ICONS; k++)
                    if (icons[k].used && !IsWindow(icons[k].hwnd)) removeIcon(&icons[k]);
            return 0;
        }
        if (msg == WM_DESTROY) { PostQuitMessage(0); return 0; }
        if (msg == WM_COPYDATA) {
            const COPYDATASTRUCT *c = (const COPYDATASTRUCT *)lp;
            if (c && c->dwData == 1 && c->lpData) handleNotify((const TRAYDATA *)c->lpData, c->cbData);
        }
        /* skicka vidare till Windows aktivitetsfält */
        if (msg == WM_COPYDATA || msg == WM_ACTIVATEAPP || msg == WM_COMMAND || msg >= WM_USER) {
            HWND real = realTray();
            if (real) {
                DWORD_PTR result = 0;
                if (msg == WM_COPYDATA) {
                    SendMessageTimeoutW(real, msg, wp, lp, SMTO_NORMAL, 4000, &result);
                    return (LRESULT)result;
                }
                if (msg >= WM_USER || msg == WM_COMMAND) {
                    SendMessageTimeoutW(real, msg, wp, lp, SMTO_ABORTIFHUNG, 1000, &result);
                    return (LRESULT)result;
                }
                PostMessageW(real, msg, wp, lp);
            }
        }
    }
    return DefWindowProcW(h, msg, wp, lp);
}

static DWORD WINAPI readInput(LPVOID unused) {
    (void)unused;
    char line[64];
    while (fgets(line, sizeof line, stdin)) PostMessageW(self, WM_COMMAND_LINE, 0, (LPARAM)_strdup(line));
    PostMessageW(self, WM_COMMAND_LINE, 0, (LPARAM)_strdup("quit")); /* Dockan har stängts */
    return 0;
}

int main(int argc, char **argv) {
    if (argc > 1) shellName = argv[1];
    SetProcessDPIAware();
    HINSTANCE inst = GetModuleHandleW(NULL);
    WNDCLASSW wc = {0};
    wc.lpfnWndProc = wndProc;
    wc.hInstance = inst;
    wc.lpszClassName = L"Shell_TrayWnd";
    InitializeCriticalSection(&lock);
    pending = CreateEventW(NULL, FALSE, FALSE, NULL);
    CreateThread(NULL, 0, writeOutput, NULL, 0, NULL);
    if (!RegisterClassW(&wc)) return 1;
    wc.lpszClassName = L"TrayNotifyWnd";
    RegisterClassW(&wc);
    self = CreateWindowExW(WS_EX_TOPMOST | WS_EX_TOOLWINDOW, L"Shell_TrayWnd", NULL, WS_POPUP | WS_CLIPCHILDREN,
                           0, 0, 0, 0, NULL, NULL, inst, NULL);
    if (!self) return 1;
    selfNotify = CreateWindowExW(0, L"TrayNotifyWnd", NULL, WS_CHILD, 0, 0, 0, 0, self, NULL, inst, NULL);
    /* även program som körs som administratör ska kunna skicka sina ikoner */
    ChangeWindowMessageFilterEx(self, WM_COPYDATA, MSGFLT_ALLOW, NULL);
    SetTimer(self, 1, 100, NULL);
    CreateThread(NULL, 0, readInput, NULL, 0, NULL);
    output("{\"type\":\"ready\"}\n");
    /* be alla program att lägga till sina ikoner på nytt */
    SendNotifyMessageW(HWND_BROADCAST, RegisterWindowMessageW(L"TaskbarCreated"), 0, 0);
    MSG m;
    while (GetMessageW(&m, NULL, 0, 0) > 0) { TranslateMessage(&m); DispatchMessageW(&m); }
    return 0;
}
