/* Test av dockan-helper: Windows-tangenten och nätverksraderna */
#define WIN32_LEAN_AND_MEAN
#define UNICODE
#define _UNICODE
#include <windows.h>
#include <stdio.h>
#include <string.h>
static int failures, seen[64][2], nseen;
#define CHECK(c, name) do { int ok_ = !!(c); printf("%s %s\n", ok_ ? "ok  " : "FEL ", name); if (!ok_) failures++; } while (0)
/* observerar vad som når resten av systemet (hakar som installeras först anropas sist) */
static LRESULT CALLBACK spy(int code, WPARAM wp, LPARAM lp) {
    const KBDLLHOOKSTRUCT *k = (const KBDLLHOOKSTRUCT *)lp;
    if (code == HC_ACTION && nseen < 64) { seen[nseen][0] = k->vkCode; seen[nseen][1] = wp == WM_KEYUP || wp == WM_SYSKEYUP; nseen++; }
    return CallNextHookEx(0, code, wp, lp);
}
static void pump(int ms) { DWORD end = GetTickCount() + ms; MSG m; while (GetTickCount() < end) { while (PeekMessageW(&m, 0, 0, 0, PM_REMOVE)) DispatchMessageW(&m); Sleep(5); } }
static void press(WORD vk, int up) { INPUT in; memset(&in, 0, sizeof in); in.type = INPUT_KEYBOARD; in.ki.wVk = vk; in.ki.dwFlags = up ? KEYEVENTF_KEYUP : 0; SendInput(1, &in, sizeof in); pump(120); }
static char out[100000]; static int outLen;
static void drain(HANDLE r) { DWORD a = 0, n; while (PeekNamedPipe(r, 0, 0, 0, &a, 0) && a && outLen < (int)sizeof out - 1) { ReadFile(r, out + outLen, sizeof out - 1 - outLen, &n, 0); outLen += n; out[outLen] = 0; } }
static int count(const char *s) { int c = 0; for (const char *p = out; (p = strstr(p, s)); p++) c++; return c; }
static int ups(int vk) { int c = 0; for (int i = 0; i < nseen; i++) if (seen[i][0] == vk && seen[i][1]) c++; return c; }

int main(void) {
    HHOOK h = SetWindowsHookExW(WH_KEYBOARD_LL, spy, GetModuleHandleW(0), 0);
    SECURITY_ATTRIBUTES sa = { sizeof sa, 0, TRUE };
    HANDLE inR, inW, outR, outW; CreatePipe(&inR, &inW, &sa, 0); CreatePipe(&outR, &outW, &sa, 1 << 20);
    SetHandleInformation(inW, HANDLE_FLAG_INHERIT, 0); SetHandleInformation(outR, HANDLE_FLAG_INHERIT, 0);
    STARTUPINFOW si = { sizeof si }; si.dwFlags = STARTF_USESTDHANDLES; si.hStdInput = inR; si.hStdOutput = outW; si.hStdError = outW;
    PROCESS_INFORMATION pi; WCHAR cmd[] = L"dockan-helper.exe run keys net";
    BOOL started = CreateProcessW(0, cmd, 0, 0, TRUE, 0, 0, 0, &si, &pi);
    CHECK(started, "startar");
    pump(2500); drain(outR);
    CHECK(strstr(out, "\"ready\"") && !strstr(out, "\"error\""), "redo, utan fel");
    CHECK(count("\"type\":\"net\"") >= 1 && strstr(out, "\"rx\":"), "natverksrader");
    { char *p = strstr(out, "{\"type\":\"net\""); if (p) printf("  %.*s\n", (int)strcspn(p, "\n"), p); }

    nseen = 0; press(VK_LWIN, 0); press(VK_LWIN, 1); drain(outR);
    CHECK(count("\"type\":\"win\"") == 1, "ensam Windows-tangent oppnar");
    CHECK(ups(VK_LWIN) == 1 && ups(0xE8) == 1, "tangenten slapps en gang, efter masktangenten");
    nseen = 0; press(VK_LWIN, 0); press('E', 0); press('E', 1); press(VK_LWIN, 1); drain(outR);
    CHECK(count("\"type\":\"win\"") == 1 && ups(VK_LWIN) == 1 && ups(0xE8) == 0, "Win+E ror vi inte");
    press(VK_CONTROL, 0); press(VK_LWIN, 0); press(VK_LWIN, 1); press(VK_CONTROL, 1); drain(outR);
    CHECK(count("\"type\":\"win\"") == 1, "Ctrl+Win ror vi inte");
    press(VK_RWIN, 0); press(VK_RWIN, 1); drain(outR);
    CHECK(count("\"type\":\"win\"") == 2, "hogra Windows-tangenten");
    DWORD w; WriteFile(inW, "winkey 0\n", 9, &w, 0); pump(300);
    nseen = 0; press(VK_LWIN, 0); press(VK_LWIN, 1); drain(outR);
    CHECK(count("\"type\":\"win\"") == 2 && ups(0xE8) == 0 && ups(VK_LWIN) == 1, "avstangd vid helskarm");
    WriteFile(inW, "winkey 1\n", 9, &w, 0); pump(300); press(VK_LWIN, 0); press(VK_LWIN, 1); drain(outR);
    CHECK(count("\"type\":\"win\"") == 3, "paslagen igen");
    nseen = 0; press(VK_CONTROL, 0); press(VK_ESCAPE, 0); press(VK_ESCAPE, 1); press(VK_CONTROL, 1); drain(outR);
    CHECK(count("\"type\":\"win\"") == 4 && ups(VK_ESCAPE) == 0, "Ctrl+Esc oppnar Appbiblioteket i stallet for startmenyn");
    nseen = 0; press(VK_ESCAPE, 0); press(VK_ESCAPE, 1); drain(outR);
    CHECK(count("\"type\":\"win\"") == 4 && ups(VK_ESCAPE) == 1, "vanlig Esc ror vi inte");
    CloseHandle(inW);
    CHECK(WaitForSingleObject(pi.hProcess, 3000) == WAIT_OBJECT_0, "avslutas nar Dockan stangs");
    UnhookWindowsHookEx(h); printf("%d fel\n", failures); return failures;
}
