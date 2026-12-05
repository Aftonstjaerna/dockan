/* Ritningen av ikoner, testad inom samma process (Wine delar inte ikoner mellan processer) */
#define main tray_main
#include "../native/tray.c"
#undef main
int main(void) {
    SetProcessDPIAware();
    char *px = renderIcon(LoadIconW(NULL, (LPCWSTR)IDI_ERROR));
    if (!px) { puts("FEL ingen bild"); return 1; }
    FILE *f = fopen("pixels.txt", "wb"); fputs(px, f); fclose(f);
    printf("ok   %d tecken\n", (int)strlen(px)); return strlen(px) != 5464;
}
