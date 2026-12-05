/* Test av dockan-tray: spelar både "riktigt aktivitetsfält" och ett program med en ikon */
#define WIN32_LEAN_AND_MEAN
#define UNICODE
#define _UNICODE
#include <windows.h>
#include <shellapi.h>
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#pragma pack(push, 4)
typedef struct { DWORD cbSize, hWnd, uID, uFlags, uCallbackMessage, hIcon; WCHAR szTip[128]; DWORD dwState, dwStateMask;
  WCHAR szInfo[256]; DWORD uVersion; WCHAR szInfoTitle[64]; DWORD dwInfoFlags; GUID guidItem; DWORD hBalloonIcon; } NID32;
typedef struct { DWORD signature, message; NID32 nid; } TRAYDATA;
#pragma pack(pop)
_Static_assert(sizeof(NID32) == 956, "NOTIFYICONDATAW (32 bit) ska vara 956 byte");

static int forwarded, got[32], ngot, failures;
static LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_COPYDATA) { forwarded++; return 77; }
    if (m == WM_APP + 5 && ngot < 32) { got[ngot++] = LOWORD(l); return 0; }
    return DefWindowProcW(h, m, w, l);
}
static void pump(int ms) { DWORD end = GetTickCount() + ms; MSG m; while (GetTickCount() < end) { while (PeekMessageW(&m, 0, 0, 0, PM_REMOVE)) DispatchMessageW(&m); Sleep(5); } }
#define CHECK(c, name) do { int ok_ = !!(c); printf("%s %s\n", ok_ ? "ok  " : "FEL ", name); if (!ok_) failures++; } while (0)
static char out[200000]; static int outLen;
static void drain(HANDLE r) { DWORD avail = 0, n; while (PeekNamedPipe(r, 0, 0, 0, &avail, 0) && avail && outLen < (int)sizeof out - 1) { ReadFile(r, out + outLen, sizeof out - 1 - outLen, &n, 0); outLen += n; out[outLen] = 0; } }

int main(void) {
    WNDCLASSW wc = {0}; wc.lpfnWndProc = proc; wc.hInstance = GetModuleHandleW(0);
    wc.lpszClassName = L"TestApp"; RegisterClassW(&wc);
    wc.lpszClassName = L"Shell_TrayWnd"; RegisterClassW(&wc);
    HWND app = CreateWindowW(L"TestApp", L"app", WS_OVERLAPPED, 0, 0, 10, 10, 0, 0, wc.hInstance, 0);
    HWND fake = CreateWindowW(L"Shell_TrayWnd", L"fake", WS_POPUP, 0, 0, 10, 10, 0, 0, wc.hInstance, 0);

    SECURITY_ATTRIBUTES sa = { sizeof sa, 0, TRUE };
    HANDLE inR, inW, outR, outW; CreatePipe(&inR, &inW, &sa, 0); CreatePipe(&outR, &outW, &sa, 1 << 20);
    SetHandleInformation(inW, HANDLE_FLAG_INHERIT, 0); SetHandleInformation(outR, HANDLE_FLAG_INHERIT, 0);
    STARTUPINFOW si = { sizeof si }; si.dwFlags = STARTF_USESTDHANDLES; si.hStdInput = inR; si.hStdOutput = outW; si.hStdError = outW;
    PROCESS_INFORMATION pi; WCHAR cmd[] = L"dockan-tray.exe traytest.exe";
    CHECK(CreateProcessW(0, cmd, 0, 0, TRUE, 0, 0, 0, &si, &pi), "hjalpprogrammet startar");
    pump(2000); drain(outR);
    CHECK(strstr(out, "\"ready\""), "ready");
    HWND tray = FindWindowW(L"Shell_TrayWnd", 0);
    DWORD owner = 0; GetWindowThreadProcessId(tray, &owner);
    CHECK(owner == pi.dwProcessId, "hjalpfonstret ligger forst");

    TRAYDATA d; memset(&d, 0, sizeof d); d.signature = 0x34753423;
    d.nid.cbSize = sizeof d.nid; d.nid.hWnd = (DWORD)(ULONG_PTR)app; d.nid.uID = 42;
    d.nid.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP; d.nid.uCallbackMessage = WM_APP + 5;
    d.nid.hIcon = (DWORD)(ULONG_PTR)LoadIconW(0, (LPCWSTR)IDI_ERROR);
    wcscpy(d.nid.szTip, L"Prov \"åäö\"\nrad 2");
    COPYDATASTRUCT c = { 1, sizeof d, &d };
    d.message = NIM_ADD; LRESULT r = SendMessageW(tray, WM_COPYDATA, (WPARAM)app, (LPARAM)&c);
    pump(1500); drain(outR);
    CHECK(r == 77 && forwarded == 1, "skickas vidare med svaret");
    CHECK(strstr(out, "\"type\":\"icon\",\"nr\":1,\"uid\":42"), "ikonen rapporteras");
    CHECK(strstr(out, "Prov \\\"åäö\\\"\\u000arad 2"), "text med aao och citattecken");

    DWORD w; const char *left = "click 1 left\n"; WriteFile(inW, left, strlen(left), &w, 0); pump(1500);
    CHECK(ngot == 3 && got[0] == WM_MOUSEMOVE && got[1] == WM_LBUTTONDOWN && got[2] == WM_LBUTTONUP, "vansterklick (gammal version)");
    d.message = NIM_SETVERSION; d.nid.uVersion = 4; SendMessageW(tray, WM_COPYDATA, 0, (LPARAM)&c);
    ngot = 0; const char *right = "click 1 right\n"; WriteFile(inW, right, strlen(right), &w, 0); pump(1500);
    CHECK(ngot == 4 && got[2] == WM_RBUTTONUP && got[3] == WM_CONTEXTMENU, "hogerklick (version 4)");

    d.message = NIM_MODIFY; d.nid.uFlags = NIF_STATE; d.nid.dwState = NIS_HIDDEN; d.nid.dwStateMask = NIS_HIDDEN;
    SendMessageW(tray, WM_COPYDATA, 0, (LPARAM)&c); pump(300); drain(outR);
    CHECK(strstr(out, "\"hidden\":true"), "dold ikon");
    d.message = NIM_DELETE; SendMessageW(tray, WM_COPYDATA, 0, (LPARAM)&c); pump(300); drain(outR);
    CHECK(strstr(out, "\"type\":\"remove\",\"nr\":1"), "borttagen ikon");
    COPYDATASTRUCT other = { 0, 8, &d }; int before = forwarded;
    CHECK(SendMessageW(tray, WM_COPYDATA, 0, (LPARAM)&other) == 77 && forwarded == before + 1, "ovriga meddelanden skickas vidare");
    COPYDATASTRUCT shortData = { 1, 6, &d }; SendMessageW(tray, WM_COPYDATA, 0, (LPARAM)&shortData);
    CHECK(WaitForSingleObject(pi.hProcess, 200) == WAIT_TIMEOUT, "tal for korta meddelanden");
    CloseHandle(inW); pump(300);
    CHECK(WaitForSingleObject(pi.hProcess, 3000) == WAIT_OBJECT_0, "avslutas nar Dockan stangs");
    printf("%d fel\n", failures); return failures;
}
