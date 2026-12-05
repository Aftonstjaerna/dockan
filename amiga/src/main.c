#include "dockan.h"
#include "config.h"
#include "icons.h"
#include "maggie.h"
#include "render.h"
#include "menu_info.h"

#include <dos/dos.h>
#include <workbench/startup.h>
#include <proto/exec.h>
#include <proto/dos.h>
#include <proto/intuition.h>
#include <proto/graphics.h>
#include <proto/gadtools.h>
#include <proto/icon.h>
#include <proto/wb.h>
#include <string.h>

/* Embedded AmigaOS version string */
static const char g_ver[] = DOCKAN_VER_STRING;

/* Global library bases */
struct IntuitionBase *IntuitionBase = NULL;
struct GfxBase       *GfxBase       = NULL;
struct Library       *GadToolsBase  = NULL;
struct Library       *IconBase      = NULL;
struct Library       *WorkbenchBase = NULL;
struct Library       *UtilityBase   = NULL;
struct Library       *DataTypesBase = NULL;
struct Library       *CyberGfxBase  = NULL;
struct Library       *MaggieBase    = NULL;

void dock_strlcpy(char *dst, const char *src, ULONG size)
{
    ULONG i = 0;
    if (!dst || size == 0) return;
    if (!src) {
        dst[0] = '\0';
        return;
    }
    while (i + 1 < size && src[i] != '\0') {
        dst[i] = src[i];
        i++;
    }
    dst[i] = '\0';
}

static void detect_os_level(DockState *state)
{
    UWORD execVer = SysBase->LibNode.lib_Version;
    UWORD iconVer = IconBase ? IconBase->lib_Version : 0;
    UWORD wbVer   = WorkbenchBase ? WorkbenchBase->lib_Version : 0;

    if (execVer >= 47 || iconVer >= 47 || wbVer >= 47) {
        state->osLevel = WB_OS_32;
    } else if (iconVer >= 44 || wbVer >= 44) {
        state->osLevel = WB_OS_39;
    } else {
        state->osLevel = WB_OS_31;
    }

    if (state->screen && GfxBase && GfxBase->LibNode.lib_Version >= 39) {
        state->screenDepth = (UWORD)GetBitMapAttr(state->screen->RastPort.BitMap, BMA_DEPTH);
    } else if (state->screen) {
        state->screenDepth = state->screen->BitMap.Depth;
    } else {
        state->screenDepth = 2;
    }

    state->isRTG = (CyberGfxBase != NULL) || (state->screenDepth > 8);
}

static BOOL open_libraries(void)
{
    IntuitionBase = (struct IntuitionBase *)OpenLibrary((CONST_STRPTR)"intuition.library", 39);
    if (!IntuitionBase) return FALSE;

    GfxBase = (struct GfxBase *)OpenLibrary((CONST_STRPTR)"graphics.library", 39);
    if (!GfxBase) return FALSE;

    GadToolsBase = OpenLibrary((CONST_STRPTR)"gadtools.library", 39);
    if (!GadToolsBase) return FALSE;

    IconBase = OpenLibrary((CONST_STRPTR)"icon.library", 39);
    if (!IconBase) return FALSE;

    WorkbenchBase = OpenLibrary((CONST_STRPTR)"workbench.library", 39);
    if (!WorkbenchBase) return FALSE;

    UtilityBase   = OpenLibrary((CONST_STRPTR)"utility.library", 39);
    DataTypesBase = OpenLibrary((CONST_STRPTR)"datatypes.library", 39);
    CyberGfxBase  = OpenLibrary((CONST_STRPTR)"cybergraphics.library", 41);

    return TRUE;
}

static void close_libraries(DockState *state)
{
    maggie_shutdown(state);

    if (CyberGfxBase)  { CloseLibrary(CyberGfxBase);  CyberGfxBase  = NULL; }
    if (DataTypesBase) { CloseLibrary(DataTypesBase); DataTypesBase = NULL; }
    if (UtilityBase)   { CloseLibrary(UtilityBase);   UtilityBase   = NULL; }
    if (WorkbenchBase) { CloseLibrary(WorkbenchBase); WorkbenchBase = NULL; }
    if (IconBase)      { CloseLibrary(IconBase);      IconBase      = NULL; }
    if (GadToolsBase)  { CloseLibrary(GadToolsBase);  GadToolsBase  = NULL; }
    if (GfxBase)       { CloseLibrary((struct Library *)GfxBase); GfxBase = NULL; }
    if (IntuitionBase) { CloseLibrary((struct Library *)IntuitionBase); IntuitionBase = NULL; }
}

static BOOL open_dock_window(DockState *state)
{
    WORD winW, winH, winX, winY;

    render_compute_layout(state, &winW, &winH);
    winX = (state->screen->Width - winW) / 2;
    winY = state->screen->Height - winH - state->cfg.bottomMargin;
    if (winX < 0) winX = 0;
    if (winY < 0) winY = 0;

    state->win = OpenWindowTags(NULL,
        WA_Left,        winX,
        WA_Top,         winY,
        WA_Width,       winW,
        WA_Height,      winH,
        WA_PubScreen,   (ULONG)state->screen,
        WA_Borderless,  TRUE,
        WA_Backdrop,    FALSE,
        WA_Activate,    FALSE,
        WA_ReportMouse, TRUE,
        WA_IDCMP,       IDCMP_MOUSEBUTTONS | IDCMP_MOUSEMOVE |
                        IDCMP_RAWKEY | IDCMP_MENUPICK | IDCMP_INTUITICKS,
        TAG_DONE);

    if (!state->win) return FALSE;

    state->appPort = CreateMsgPort();
    if (state->appPort) {
        state->appWin = AddAppWindowA(1, 0, state->win, state->appPort, NULL);
    }

    menu_setup(state);
    return TRUE;
}

static void resize_dock_window(DockState *state)
{
    WORD winW, winH, winX, winY;
    if (!state || !state->win || !state->screen) return;

    render_compute_layout(state, &winW, &winH);
    winX = (state->screen->Width - winW) / 2;
    winY = state->screen->Height - winH - state->cfg.bottomMargin;
    if (winX < 0) winX = 0;
    if (winY < 0) winY = 0;

    ChangeWindowBox(state->win, winX, winY, winW, winH);
}

static void handle_app_messages(DockState *state)
{
    struct AppMessage *am;
    BOOL changed = FALSE;

    if (!state || !state->appPort) return;

    while ((am = (struct AppMessage *)GetMsg(state->appPort)) != NULL) {
        ULONG i;
        for (i = 0; i < (ULONG)am->am_NumArgs; i++) {
            struct WBArg *arg = &am->am_ArgList[i];
            char path[MAX_PATH_LEN];

            path[0] = '\0';
            if (arg->wa_Lock) {
                if (NameFromLock(arg->wa_Lock, (STRPTR)path, sizeof(path))) {
                    if (arg->wa_Name && arg->wa_Name[0] != '\0') {
                        AddPart((STRPTR)path, (CONST_STRPTR)arg->wa_Name, sizeof(path));
                    }
                    if (icons_add_item(state, path, TRUE)) {
                        changed = TRUE;
                    }
                }
            } else if (arg->wa_Name && arg->wa_Name[0] != '\0') {
                if (icons_add_item(state, (const char *)arg->wa_Name, TRUE)) {
                    changed = TRUE;
                }
            }
        }
        ReplyMsg((struct Message *)am);
    }

    if (changed) {
        config_save(state, DOCKAN_PREFS_PATH);
        resize_dock_window(state);
        render_dock(state);
    }
}

static void run_event_loop(DockState *state)
{
    ULONG winSig;
    ULONG appSig;
    ULONG waitMask;
    WORD  contextItem = -1;
    WORD  tickCounter = 0;

    winSig = 1L << state->win->UserPort->mp_SigBit;
    appSig = state->appPort ? (1L << state->appPort->mp_SigBit) : 0;
    waitMask = winSig | appSig | SIGBREAKF_CTRL_C;

    state->running = TRUE;
    render_update_sysinfo(state);
    render_dock(state);

    while (state->running) {
        ULONG signals = Wait(waitMask);

        if (signals & SIGBREAKF_CTRL_C) {
            state->running = FALSE;
            break;
        }

        if (appSig && (signals & appSig)) {
            handle_app_messages(state);
        }

        if (signals & winSig) {
            struct IntuiMessage *msg;
            while ((msg = (struct IntuiMessage *)GetMsg(state->win->UserPort)) != NULL) {
                ULONG cls  = msg->Class;
                UWORD code = msg->Code;
                WORD  mx   = msg->MouseX;
                WORD  my   = msg->MouseY;
                ReplyMsg((struct Message *)msg);

                switch (cls) {
                    case IDCMP_MOUSEMOVE: {
                        WORD hit = render_hit_test(state, mx, my);
                        if (hit != state->hoverIndex) {
                            state->hoverIndex = hit;
                            render_dock(state);
                        }
                        break;
                    }

                    case IDCMP_MOUSEBUTTONS:
                        if (code == SELECTDOWN) {
                            WORD hit = render_hit_test(state, mx, my);
                            if (hit >= 0) {
                                icons_launch_item(state, hit);
                                render_dock(state);
                            }
                        } else if (code == MENUDOWN) {
                            contextItem = render_hit_test(state, mx, my);
                        }
                        break;

                    case IDCMP_MENUPICK:
                        menu_handle_pick(state, code, contextItem);
                        contextItem = -1;
                        if (state->running) {
                            resize_dock_window(state);
                            render_dock(state);
                        }
                        break;

                    case IDCMP_RAWKEY:
                        if (code == 0x45) { /* ESC key */
                            state->running = FALSE;
                        }
                        break;

                    case IDCMP_INTUITICKS:
                        tickCounter++;
                        if (tickCounter >= 10) {
                            tickCounter = 0;
                            render_update_sysinfo(state);
                            render_dock(state);
                        }
                        break;

                    default:
                        break;
                }
            }
        }
    }
}

static void cleanup_state(DockState *state)
{
    if (!state) return;

    menu_cleanup(state);

    if (state->appWin) {
        RemoveAppWindow(state->appWin);
        state->appWin = NULL;
    }
    if (state->appPort) {
        struct Message *m;
        while ((m = GetMsg(state->appPort)) != NULL) {
            ReplyMsg(m);
        }
        DeleteMsgPort(state->appPort);
        state->appPort = NULL;
    }
    if (state->win) {
        CloseWindow(state->win);
        state->win = NULL;
    }

    icons_free_all(state);
    render_free_pens(state);

    if (state->visualInfo && GadToolsBase) {
        FreeVisualInfo(state->visualInfo);
        state->visualInfo = NULL;
    }
    if (state->screen && IntuitionBase) {
        UnlockPubScreen(NULL, state->screen);
        state->screen = NULL;
    }

    close_libraries(state);
}

int main(int argc, char **argv)
{
    DockState *state;
    WORD i;

    (void)argc;
    (void)argv;
    (void)g_ver;

    state = (DockState *)AllocVec(sizeof(DockState), MEMF_CLEAR);
    if (!state) {
        return RETURN_FAIL;
    }

    state->hoverIndex  = -1;
    state->activeIndex = -1;
    for (i = 0; i < 8; i++) state->pens[i] = -1;

    if (!open_libraries()) {
        cleanup_state(state);
        FreeVec(state);
        return RETURN_FAIL;
    }

    state->screen = LockPubScreen(NULL);
    if (!state->screen) {
        cleanup_state(state);
        FreeVec(state);
        return RETURN_FAIL;
    }

    state->visualInfo = GetVisualInfoA(state->screen, NULL);
    if (!state->visualInfo) {
        cleanup_state(state);
        FreeVec(state);
        return RETURN_FAIL;
    }

    detect_os_level(state);
    config_load(state, DOCKAN_PREFS_PATH);
    maggie_init(state);
    render_alloc_pens(state);

    if (!open_dock_window(state)) {
        cleanup_state(state);
        FreeVec(state);
        return RETURN_FAIL;
    }

    run_event_loop(state);

    cleanup_state(state);
    FreeVec(state);
    return RETURN_OK;
}
