#include "icons.h"
#include <dos/dostags.h>
#include <proto/exec.h>
#include <proto/dos.h>
#include <proto/intuition.h>
#include <proto/graphics.h>
#include <proto/icon.h>
#include <proto/wb.h>
#include <string.h>

static void extract_basename(const char *path, char *out, ULONG outSize)
{
    const char *p = path;
    const char *lastSep = NULL;
    ULONG len;

    while (*p) {
        if (*p == '/' || *p == ':') {
            lastSep = p;
        }
        p++;
    }
    if (lastSep && *(lastSep + 1) != '\0') {
        dock_strlcpy(out, lastSep + 1, outSize);
    } else {
        dock_strlcpy(out, path, outSize);
    }

    len = strlen(out);
    if (len > 5 && strcmp(out + len - 5, ".info") == 0) {
        out[len - 5] = '\0';
    }
    if (len > 0 && out[len - 1] == ':') {
        out[len - 1] = '\0';
    }
}

static void strip_info_suffix(const char *src, char *dst, ULONG dstSize)
{
    ULONG len;
    dock_strlcpy(dst, src, dstSize);
    len = strlen(dst);
    if (len > 5 && strcmp(dst + len - 5, ".info") == 0) {
        dst[len - 5] = '\0';
    }
}

const char *icons_type_name(ULONG iconType)
{
    switch (iconType) {
        case WBDISK:     return "Disk";
        case WBDRAWER:   return "Drawer";
        case WBTOOL:     return "Tool";
        case WBPROJECT:  return "Project";
        case WBGARBAGE:  return "Trashcan";
        case WBDEVICE:   return "Device";
        case WBKICK:     return "Kickstart";
        default:         return "Unknown";
    }
}

static void scan_version_string(const char *path, char *out, ULONG outSize)
{
    BPTR fh;
    UBYTE *buf;
    LONG bytesRead;
    LONG i;
    const LONG scanSize = 32768;

    dock_strlcpy(out, "(none)", outSize);

    fh = Open((CONST_STRPTR)path, MODE_OLDFILE);
    if (!fh) return;

    buf = (UBYTE *)AllocVec(scanSize, MEMF_ANY);
    if (!buf) {
        Close(fh);
        return;
    }

    bytesRead = Read(fh, buf, scanSize);
    Close(fh);

    if (bytesRead > 6) {
        for (i = 0; i <= bytesRead - 6; i++) {
            if (buf[i] == '$' && buf[i + 1] == 'V' && buf[i + 2] == 'E' &&
                buf[i + 3] == 'R' && buf[i + 4] == ':') {
                ULONG j = 0;
                LONG k = i + 5;
                while (k < bytesRead && buf[k] == ' ') k++;
                while (k < bytesRead && j < outSize - 1 &&
                       buf[k] != '\0' && buf[k] != '\n' && buf[k] != '\r') {
                    out[j++] = (char)buf[k++];
                }
                out[j] = '\0';
                break;
            }
        }
    }

    FreeVec(buf);
}

void icons_inspect_item(DockItem *item)
{
    BPTR lock;
    struct FileInfoBlock *fib;

    if (!item) return;

    item->fileSize = 0;
    item->stackSize = 4096;
    item->iconType = WBTOOL;
    dock_strlcpy(item->verString, "(none)", sizeof(item->verString));
    dock_strlcpy(item->toolTypes, "(none)", sizeof(item->toolTypes));

    if (item->diskObj) {
        item->iconType = (ULONG)item->diskObj->do_Type;
        item->stackSize = (ULONG)item->diskObj->do_StackSize;
        if (item->stackSize < 4096) item->stackSize = 4096;

        if (item->diskObj->do_ToolTypes && item->diskObj->do_ToolTypes[0]) {
            STRPTR *tt = item->diskObj->do_ToolTypes;
            int idx = 0;
            item->toolTypes[0] = '\0';
            while (tt[idx] && idx < 12) {
                if (idx > 0) {
                    strncat(item->toolTypes, ", ",
                            sizeof(item->toolTypes) - strlen(item->toolTypes) - 1);
                }
                strncat(item->toolTypes, (const char *)tt[idx],
                        sizeof(item->toolTypes) - strlen(item->toolTypes) - 1);
                idx++;
            }
        }
    }

    lock = Lock((CONST_STRPTR)item->path, ACCESS_READ);
    if (lock) {
        fib = (struct FileInfoBlock *)AllocDosObject(DOS_FIB, NULL);
        if (fib) {
            if (Examine(lock, fib)) {
                if (fib->fib_DirEntryType < 0) {
                    item->fileSize = (ULONG)fib->fib_Size;
                }
            }
            FreeDosObject(DOS_FIB, fib);
        }
        UnLock(lock);
    }

    if (item->iconType == WBTOOL || item->iconType == WBPROJECT) {
        scan_version_string(item->path, item->verString, sizeof(item->verString));
    }
}

static struct DiskObject *load_disk_object(DockState *state, const char *path)
{
    if (!IconBase) return NULL;

#ifdef ICONGETA_Screen
    if (IconBase->lib_Version >= 44 && state->screen) {
        struct TagItem tags[3];
        tags[0].ti_Tag  = ICONGETA_Screen;
        tags[0].ti_Data = (ULONG)state->screen;
        tags[1].ti_Tag  = ICONGETA_FailIfUnavailable;
        tags[1].ti_Data = FALSE;
        tags[2].ti_Tag  = TAG_DONE;
        tags[2].ti_Data = 0;
        return GetIconTagList((CONST_STRPTR)path, tags);
    }
#endif
    return GetDiskObjectNew((CONST_STRPTR)path);
}

BOOL icons_add_item(DockState *state, const char *path, BOOL pinned)
{
    DockItem *item;
    char cleanPath[MAX_PATH_LEN];
    WORD i;

    if (!state || !path || path[0] == '\0') return FALSE;
    if (state->itemCount >= MAX_DOCK_ITEMS) return FALSE;

    strip_info_suffix(path, cleanPath, sizeof(cleanPath));

    /* Avoid duplicates */
    for (i = 0; i < state->itemCount; i++) {
        if (strcmp(state->items[i].path, cleanPath) == 0) {
            state->items[i].pinned = pinned;
            return TRUE;
        }
    }

    item = &state->items[state->itemCount];
    memset(item, 0, sizeof(DockItem));
    dock_strlcpy(item->path, cleanPath, sizeof(item->path));
    extract_basename(cleanPath, item->name, sizeof(item->name));
    item->pinned = pinned;
    item->diskObj = load_disk_object(state, cleanPath);
    icons_inspect_item(item);

    state->itemCount++;
    return TRUE;
}

void icons_remove_item(DockState *state, WORD index)
{
    WORD i;
    if (!state || index < 0 || index >= state->itemCount) return;

    if (state->items[index].diskObj && IconBase) {
        FreeDiskObject(state->items[index].diskObj);
        state->items[index].diskObj = NULL;
    }

    for (i = index; i < state->itemCount - 1; i++) {
        state->items[i] = state->items[i + 1];
    }
    state->itemCount--;
    memset(&state->items[state->itemCount], 0, sizeof(DockItem));

    if (state->hoverIndex >= state->itemCount) state->hoverIndex = -1;
    if (state->activeIndex >= state->itemCount) state->activeIndex = -1;
}

void icons_free_all(DockState *state)
{
    WORD i;
    if (!state) return;
    for (i = 0; i < state->itemCount; i++) {
        if (state->items[i].diskObj && IconBase) {
            FreeDiskObject(state->items[i].diskObj);
            state->items[i].diskObj = NULL;
        }
    }
    state->itemCount = 0;
}

void icons_reload_all(DockState *state)
{
    WORD i;
    if (!state || !IconBase) return;
    for (i = 0; i < state->itemCount; i++) {
        if (state->items[i].diskObj) {
            FreeDiskObject(state->items[i].diskObj);
            state->items[i].diskObj = NULL;
        }
        state->items[i].diskObj = load_disk_object(state, state->items[i].path);
        icons_inspect_item(&state->items[i]);
    }
}

BOOL icons_launch_item(DockState *state, WORD index)
{
    DockItem *item;
    BPTR inFH, outFH;
    struct TagItem sysTags[5];
    char cmd[MAX_PATH_LEN + 16];

    if (!state || index < 0 || index >= state->itemCount) return FALSE;
    item = &state->items[index];
    item->running = TRUE;
    state->activeIndex = index;

    /* WB 3.9 / 3.2: OpenWorkbenchObjectA handles tools, drawers, projects */
#ifdef WBOPENA_ArgLock
    if (WorkbenchBase && WorkbenchBase->lib_Version >= 44) {
        struct TagItem wbTags[1];
        wbTags[0].ti_Tag  = TAG_DONE;
        wbTags[0].ti_Data = 0;
        if (OpenWorkbenchObjectA((CONST_STRPTR)item->path, wbTags)) {
            return TRUE;
        }
    }
#endif

    /* WB 3.1 fallback: Run asynchronously via SystemTagList */
    inFH  = Open((CONST_STRPTR)"NIL:", MODE_OLDFILE);
    outFH = Open((CONST_STRPTR)"NIL:", MODE_NEWFILE);
    if (!inFH || !outFH) {
        if (inFH)  Close(inFH);
        if (outFH) Close(outFH);
        return FALSE;
    }

    dock_strlcpy(cmd, "\"", sizeof(cmd));
    strncat(cmd, item->path, sizeof(cmd) - strlen(cmd) - 1);
    strncat(cmd, "\"", sizeof(cmd) - strlen(cmd) - 1);

    sysTags[0].ti_Tag  = SYS_Asynch;
    sysTags[0].ti_Data = TRUE;
    sysTags[1].ti_Tag  = SYS_Input;
    sysTags[1].ti_Data = (ULONG)inFH;
    sysTags[2].ti_Tag  = SYS_Output;
    sysTags[2].ti_Data = (ULONG)outFH;
    sysTags[3].ti_Tag  = NP_StackSize;
    sysTags[3].ti_Data = item->stackSize >= 4096 ? item->stackSize : 8192;
    sysTags[4].ti_Tag  = TAG_DONE;
    sysTags[4].ti_Data = 0;

    if (SystemTagList((CONST_STRPTR)cmd, sysTags) == -1) {
        Close(inFH);
        Close(outFH);
        return FALSE;
    }
    return TRUE;
}

void icons_draw_item(DockState *state, struct RastPort *rp, WORD index,
                     WORD x, WORD y, WORD size, BOOL hovered)
{
    DockItem *item;
    struct DiskObject *dobj;

    if (!state || !rp || index < 0 || index >= state->itemCount) return;
    item = &state->items[index];
    dobj = item->diskObj;

    if (dobj) {
#ifdef ICONDRAWA_Frameless
        if (IconBase && IconBase->lib_Version >= 44) {
            struct TagItem drawTags[3];
            ULONG flags = IDS_NORMAL;
            if (hovered) flags = IDS_SELECTED;
            drawTags[0].ti_Tag  = ICONDRAWA_Frameless;
            drawTags[0].ti_Data = TRUE;
            drawTags[1].ti_Tag  = ICONDRAWA_Borderless;
            drawTags[1].ti_Data = TRUE;
            drawTags[2].ti_Tag  = TAG_DONE;
            drawTags[2].ti_Data = 0;
            DrawIconStateA(rp, dobj, NULL, x, y, flags, drawTags);
            return;
        }
#endif
        /* WB 3.1 planar GadgetRender fallback */
        {
            struct Image *img = (struct Image *)dobj->do_Gadget.GadgetRender;
            if (hovered && dobj->do_Gadget.SelectRender) {
                img = (struct Image *)dobj->do_Gadget.SelectRender;
            }
            if (img) {
                WORD dx = x + (size - img->Width) / 2;
                WORD dy = y + (size - img->Height) / 2;
                if (dx < x) dx = x;
                if (dy < y) dy = y;
                DrawImage(rp, img, dx, dy);
                return;
            }
        }
    }

    /* Fallback placeholder glyph if no .info icon was found */
    SetAPen(rp, state->pens[2] >= 0 ? state->pens[2] : 2);
    RectFill(rp, x + 4, y + 4, x + size - 5, y + size - 5);
    SetAPen(rp, state->pens[1] >= 0 ? state->pens[1] : 1);
    Move(rp, x + 4, y + 4);
    Draw(rp, x + size - 5, y + 4);
    Draw(rp, x + size - 5, y + size - 5);
    Draw(rp, x + 4, y + size - 5);
    Draw(rp, x + 4, y + 4);
}
