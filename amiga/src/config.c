#include "config.h"
#include "icons.h"
#include <proto/dos.h>
#include <string.h>

static int dock_tolower(int c)
{
    if (c >= 'A' && c <= 'Z') {
        return c + ('a' - 'A');
    }
    return c;
}

static int dock_stricmp(const char *a, const char *b)
{
    while (*a && *b) {
        int ca = dock_tolower((unsigned char)*a);
        int cb = dock_tolower((unsigned char)*b);
        if (ca != cb) {
            return ca - cb;
        }
        a++;
        b++;
    }
    return dock_tolower((unsigned char)*a) - dock_tolower((unsigned char)*b);
}

static void trim_line(char *s)
{
    int len = strlen(s);
    while (len > 0 && (s[len - 1] == '\n' || s[len - 1] == '\r' ||
                       s[len - 1] == ' '  || s[len - 1] == '\t')) {
        s[--len] = '\0';
    }
}

static BOOL parse_bool(const char *val)
{
    if (!val) return FALSE;
    if (dock_stricmp(val, "1") == 0 ||
        dock_stricmp(val, "true") == 0 ||
        dock_stricmp(val, "yes") == 0 ||
        dock_stricmp(val, "on") == 0) {
        return TRUE;
    }
    return FALSE;
}

const char *config_theme_name(DockTheme theme)
{
    switch (theme) {
        case THEME_WB31:      return "wb31";
        case THEME_WB32:      return "wb32";
        case THEME_OS39_GLOW: return "os39";
        case THEME_MAGICWB:   return "magicwb";
        case THEME_AQUA:      return "aqua";
        case THEME_GLASS:     return "glass";
        default:              return "wb32";
    }
}

DockTheme config_parse_theme(const char *name)
{
    if (!name) return THEME_WB32;
    if (dock_stricmp(name, "wb31") == 0)      return THEME_WB31;
    if (dock_stricmp(name, "wb32") == 0)      return THEME_WB32;
    if (dock_stricmp(name, "os39") == 0 ||
        dock_stricmp(name, "glow") == 0)      return THEME_OS39_GLOW;
    if (dock_stricmp(name, "magicwb") == 0)   return THEME_MAGICWB;
    if (dock_stricmp(name, "aqua") == 0)      return THEME_AQUA;
    if (dock_stricmp(name, "glass") == 0)     return THEME_GLASS;
    return THEME_WB32;
}

void config_set_defaults(DockConfig *cfg)
{
    cfg->theme        = THEME_WB32;
    cfg->iconSize     = 40;
    cfg->hoverZoom    = 8;
    cfg->bottomMargin = 6;
    cfg->useMaggie    = TRUE;
    cfg->showClock    = TRUE;
    cfg->showSysInfo  = TRUE;
    cfg->showLabels   = TRUE;
}

static void add_default_items(DockState *state)
{
    /* Sensible default Workbench items if no prefs file exists */
    icons_add_item(state, "SYS:System/Shell", TRUE);
    icons_add_item(state, "SYS:Prefs", TRUE);
    icons_add_item(state, "SYS:Utilities/MultiView", TRUE);
    icons_add_item(state, "SYS:Tools/Calculator", TRUE);
}

BOOL config_load(DockState *state, const char *path)
{
    BPTR fh;
    char line[384];
    BOOL loadedAnyItem = FALSE;

    config_set_defaults(&state->cfg);

    /* Adapt default theme to detected OS level */
    if (state->osLevel == WB_OS_31) {
        state->cfg.theme = THEME_WB31;
    } else if (state->osLevel == WB_OS_39) {
        state->cfg.theme = THEME_OS39_GLOW;
    } else {
        state->cfg.theme = THEME_WB32;
    }

    fh = Open((CONST_STRPTR)path, MODE_OLDFILE);
    if (!fh) {
        add_default_items(state);
        return FALSE;
    }

    while (FGets(fh, (STRPTR)line, sizeof(line))) {
        char *eq;
        char *key;
        char *val;

        trim_line(line);
        if (line[0] == '\0' || line[0] == '#' || line[0] == ';') {
            continue;
        }

        eq = strchr(line, '=');
        if (!eq) continue;
        *eq = '\0';
        key = line;
        val = eq + 1;

        if (dock_stricmp(key, "theme") == 0) {
            state->cfg.theme = config_parse_theme(val);
        } else if (dock_stricmp(key, "icon_size") == 0) {
            LONG v = 40;
            StrToLong((CONST_STRPTR)val, &v);
            if (v >= 24 && v <= 64) state->cfg.iconSize = (WORD)v;
        } else if (dock_stricmp(key, "hover_zoom") == 0) {
            LONG v = 8;
            StrToLong((CONST_STRPTR)val, &v);
            if (v >= 0 && v <= 16) state->cfg.hoverZoom = (WORD)v;
        } else if (dock_stricmp(key, "bottom_margin") == 0) {
            LONG v = 6;
            StrToLong((CONST_STRPTR)val, &v);
            if (v >= 0 && v <= 48) state->cfg.bottomMargin = (WORD)v;
        } else if (dock_stricmp(key, "maggie3d") == 0) {
            state->cfg.useMaggie = parse_bool(val);
        } else if (dock_stricmp(key, "show_clock") == 0) {
            state->cfg.showClock = parse_bool(val);
        } else if (dock_stricmp(key, "show_sysinfo") == 0) {
            state->cfg.showSysInfo = parse_bool(val);
        } else if (dock_stricmp(key, "show_labels") == 0) {
            state->cfg.showLabels = parse_bool(val);
        } else if (strncmp(key, "item", 4) == 0 && val[0] != '\0') {
            icons_add_item(state, val, TRUE);
            loadedAnyItem = TRUE;
        }
    }

    Close(fh);

    if (!loadedAnyItem && state->itemCount == 0) {
        add_default_items(state);
    }
    return TRUE;
}

static void write_int_kv(BPTR fh, const char *key, LONG val)
{
    char buf[96];
    char num[24];
    int i = 0;
    LONG n = val;
    BOOL neg = FALSE;

    if (n < 0) {
        neg = TRUE;
        n = -n;
    }
    if (n == 0) {
        num[i++] = '0';
    } else {
        char tmp[24];
        int j = 0;
        while (n > 0 && j < 22) {
            tmp[j++] = (char)('0' + (n % 10));
            n /= 10;
        }
        if (neg) num[i++] = '-';
        while (j > 0) {
            num[i++] = tmp[--j];
        }
    }
    num[i] = '\0';

    dock_strlcpy(buf, key, sizeof(buf));
    strncat(buf, "=", sizeof(buf) - strlen(buf) - 1);
    strncat(buf, num, sizeof(buf) - strlen(buf) - 1);
    strncat(buf, "\n", sizeof(buf) - strlen(buf) - 1);
    FPuts(fh, (CONST_STRPTR)buf);
}

BOOL config_save(const DockState *state, const char *path)
{
    BPTR fh;
    char buf[320];
    WORD i;

    fh = Open((CONST_STRPTR)path, MODE_NEWFILE);
    if (!fh) return FALSE;

    FPuts(fh, (CONST_STRPTR)"# Dockan 2.0 Amiga Configuration\n");

    dock_strlcpy(buf, "theme=", sizeof(buf));
    strncat(buf, config_theme_name(state->cfg.theme), sizeof(buf) - strlen(buf) - 1);
    strncat(buf, "\n", sizeof(buf) - strlen(buf) - 1);
    FPuts(fh, (CONST_STRPTR)buf);

    write_int_kv(fh, "icon_size", state->cfg.iconSize);
    write_int_kv(fh, "hover_zoom", state->cfg.hoverZoom);
    write_int_kv(fh, "bottom_margin", state->cfg.bottomMargin);
    write_int_kv(fh, "maggie3d", state->cfg.useMaggie ? 1 : 0);
    write_int_kv(fh, "show_clock", state->cfg.showClock ? 1 : 0);
    write_int_kv(fh, "show_sysinfo", state->cfg.showSysInfo ? 1 : 0);
    write_int_kv(fh, "show_labels", state->cfg.showLabels ? 1 : 0);

    for (i = 0; i < state->itemCount; i++) {
        if (!state->items[i].pinned) continue;
        dock_strlcpy(buf, "item=", sizeof(buf));
        strncat(buf, state->items[i].path, sizeof(buf) - strlen(buf) - 1);
        strncat(buf, "\n", sizeof(buf) - strlen(buf) - 1);
        FPuts(fh, (CONST_STRPTR)buf);
    }

    Close(fh);
    return TRUE;
}
