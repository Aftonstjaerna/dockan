#include "menu_info.h"
#include "icons.h"
#include "config.h"
#include "render.h"
#include "maggie.h"
#include <proto/intuition.h>
#include <proto/gadtools.h>

enum {
    MENU_ID_LAUNCH = 100,
    MENU_ID_INFO,
    MENU_ID_PIN,
    MENU_ID_REMOVE,

    MENU_ID_THEME_WB31 = 200,
    MENU_ID_THEME_WB32,
    MENU_ID_THEME_OS39,
    MENU_ID_THEME_MAGICWB,
    MENU_ID_THEME_AQUA,
    MENU_ID_THEME_GLASS,

    MENU_ID_SAVE = 300,
    MENU_ID_MAGGIE,
    MENU_ID_QUIT
};

static struct NewMenu g_newMenu[] = {
    { NM_TITLE, (STRPTR)"Icon",           NULL, 0, 0, NULL },
    { NM_ITEM,  (STRPTR)"Launch",         (STRPTR)"L", 0, 0, (APTR)MENU_ID_LAUNCH },
    { NM_ITEM,  (STRPTR)"Information...", (STRPTR)"I", 0, 0, (APTR)MENU_ID_INFO },
    { NM_ITEM,  (STRPTR)"Pin / Unpin",    (STRPTR)"P", 0, 0, (APTR)MENU_ID_PIN },
    { NM_ITEM,  NM_BARLABEL,              NULL, 0, 0, NULL },
    { NM_ITEM,  (STRPTR)"Remove",         (STRPTR)"R", 0, 0, (APTR)MENU_ID_REMOVE },

    { NM_TITLE, (STRPTR)"Theme",          NULL, 0, 0, NULL },
    { NM_ITEM,  (STRPTR)"Workbench 3.1",  NULL, 0, 0, (APTR)MENU_ID_THEME_WB31 },
    { NM_ITEM,  (STRPTR)"Workbench 3.2",  NULL, 0, 0, (APTR)MENU_ID_THEME_WB32 },
    { NM_ITEM,  (STRPTR)"OS 3.9 Glow",    NULL, 0, 0, (APTR)MENU_ID_THEME_OS39 },
    { NM_ITEM,  (STRPTR)"MagicWB 8-Col",  NULL, 0, 0, (APTR)MENU_ID_THEME_MAGICWB },
    { NM_ITEM,  (STRPTR)"Mac OS X Aqua",  NULL, 0, 0, (APTR)MENU_ID_THEME_AQUA },
    { NM_ITEM,  (STRPTR)"Glass",          NULL, 0, 0, (APTR)MENU_ID_THEME_GLASS },

    { NM_TITLE, (STRPTR)"Dockan",         NULL, 0, 0, NULL },
    { NM_ITEM,  (STRPTR)"Save Prefs",     (STRPTR)"S", 0, 0, (APTR)MENU_ID_SAVE },
    { NM_ITEM,  (STRPTR)"Toggle Maggie 3D", (STRPTR)"M", 0, 0, (APTR)MENU_ID_MAGGIE },
    { NM_ITEM,  NM_BARLABEL,              NULL, 0, 0, NULL },
    { NM_ITEM,  (STRPTR)"Quit",           (STRPTR)"Q", 0, 0, (APTR)MENU_ID_QUIT },

    { NM_END, NULL, NULL, 0, 0, NULL }
};

BOOL menu_setup(DockState *state)
{
    if (!state || !state->win || !state->visualInfo || !GadToolsBase) {
        return FALSE;
    }

    state->popupMenu = CreateMenusA(g_newMenu, NULL);
    if (!state->popupMenu) {
        return FALSE;
    }

    if (!LayoutMenusA(state->popupMenu, state->visualInfo, NULL)) {
        FreeMenus(state->popupMenu);
        state->popupMenu = NULL;
        return FALSE;
    }

    SetMenuStrip(state->win, state->popupMenu);
    return TRUE;
}

void menu_cleanup(DockState *state)
{
    if (!state) return;

    if (state->win) {
        ClearMenuStrip(state->win);
    }
    if (state->popupMenu && GadToolsBase) {
        FreeMenus(state->popupMenu);
        state->popupMenu = NULL;
    }
}

void menu_show_item_info(DockState *state, WORD index)
{
    DockItem *item;
    struct EasyStruct es;
    ULONG args[7];
    LONG res;

    if (!state || index < 0 || index >= state->itemCount) return;

    item = &state->items[index];
    icons_inspect_item(item);

    es.es_StructSize   = sizeof(struct EasyStruct);
    es.es_Flags        = 0;
    es.es_Title        = (UBYTE *)"Dockan - Information";
    es.es_TextFormat   = (UBYTE *)
        "Name: %s (%s)\n"
        "Path: %s\n"
        "Pinned: %s\n"
        "File Size: %lu bytes\n"
        "Stack Size: %lu bytes\n"
        "Version: %s\n"
        "ToolTypes: %s";
    es.es_GadgetFormat = (UBYTE *)"Launch|Close";

    args[0] = (ULONG)item->name;
    args[1] = (ULONG)icons_type_name(item->iconType);
    args[2] = (ULONG)item->path;
    args[3] = (ULONG)(item->pinned ? "Yes" : "No");
    args[4] = item->fileSize;
    args[5] = item->stackSize;
    args[6] = (ULONG)item->verString;
    /* Note: EasyRequestArgs varargs pointer uses args[0..7]; allocate 8 entries */
    {
        ULONG fullArgs[8];
        int i;
        for (i = 0; i < 7; i++) fullArgs[i] = args[i];
        fullArgs[7] = (ULONG)item->toolTypes;

        res = EasyRequestArgs(state->win, &es, NULL, (APTR)fullArgs);
        if (res == 1) {
            icons_launch_item(state, index);
        }
    }
}

void menu_handle_pick(DockState *state, UWORD menuNumber, WORD contextItem)
{
    struct MenuItem *mi;
    ULONG id;
    WORD target;

    if (!state || !state->popupMenu) return;

    target = contextItem >= 0 ? contextItem : state->hoverIndex;
    if (target < 0 && state->itemCount > 0) target = 0;

    while (menuNumber != MENUNULL) {
        mi = ItemAddress(state->popupMenu, menuNumber);
        if (!mi) break;

        id = (ULONG)GTMENUITEM_USERDATA(mi);
        switch (id) {
            case MENU_ID_LAUNCH:
                if (target >= 0) icons_launch_item(state, target);
                break;

            case MENU_ID_INFO:
                if (target >= 0) menu_show_item_info(state, target);
                break;

            case MENU_ID_PIN:
                if (target >= 0 && target < state->itemCount) {
                    state->items[target].pinned = !state->items[target].pinned;
                    config_save(state, DOCKAN_PREFS_PATH);
                }
                break;

            case MENU_ID_REMOVE:
                if (target >= 0) {
                    icons_remove_item(state, target);
                    config_save(state, DOCKAN_PREFS_PATH);
                    render_dock(state);
                }
                break;

            case MENU_ID_THEME_WB31:
            case MENU_ID_THEME_WB32:
            case MENU_ID_THEME_OS39:
            case MENU_ID_THEME_MAGICWB:
            case MENU_ID_THEME_AQUA:
            case MENU_ID_THEME_GLASS:
                state->cfg.theme = (DockTheme)(id - MENU_ID_THEME_WB31);
                render_alloc_pens(state);
                render_dock(state);
                break;

            case MENU_ID_SAVE:
                config_save(state, DOCKAN_PREFS_PATH);
                break;

            case MENU_ID_MAGGIE:
                state->cfg.useMaggie = !state->cfg.useMaggie;
                if (state->cfg.useMaggie) {
                    maggie_init(state);
                } else {
                    maggie_shutdown(state);
                    maggie_detect_vampire(state);
                }
                render_dock(state);
                break;

            case MENU_ID_QUIT:
                state->running = FALSE;
                break;

            default:
                break;
        }

        menuNumber = mi->NextSelect;
    }
}
