#include "render.h"
#include "icons.h"
#include "maggie.h"
#include <dos/datetime.h>
#include <graphics/view.h>
#include <proto/exec.h>
#include <proto/dos.h>
#include <proto/intuition.h>
#include <proto/graphics.h>
#include <string.h>

typedef struct {
    UBYTE r, g, b;
} RGB8;

typedef struct {
    RGB8 bg;
    RGB8 light;
    RGB8 dark;
    RGB8 text;
    RGB8 accent;
    RGB8 well;
    RGB8 muted;
    RGB8 glass;
} ThemePalette;

static const ThemePalette g_palettes[THEME_COUNT] = {
    /* THEME_WB31 */
    {
        {0xAA, 0xAA, 0xAA}, {0xFF, 0xFF, 0xFF}, {0x00, 0x00, 0x00}, {0x00, 0x00, 0x00},
        {0x66, 0x88, 0xBB}, {0x95, 0x95, 0x95}, {0x44, 0x44, 0x44}, {0xCC, 0xCC, 0xCC}
    },
    /* THEME_WB32 */
    {
        {0x8E, 0x96, 0xA0}, {0xE8, 0xEC, 0xF0}, {0x28, 0x2E, 0x36}, {0x10, 0x14, 0x18},
        {0x30, 0x68, 0xA8}, {0x78, 0x80, 0x8C}, {0x40, 0x48, 0x52}, {0xB8, 0xC4, 0xD4}
    },
    /* THEME_OS39_GLOW */
    {
        {0x6E, 0x7A, 0x8A}, {0xD8, 0xE2, 0xEC}, {0x1E, 0x24, 0x2C}, {0xFF, 0xFF, 0xFF},
        {0xFF, 0x88, 0x11}, {0x54, 0x60, 0x70}, {0xB0, 0xBC, 0xCA}, {0x98, 0xB0, 0xC8}
    },
    /* THEME_MAGICWB */
    {
        {0x95, 0x95, 0x95}, {0xFF, 0xFF, 0xFF}, {0x00, 0x00, 0x00}, {0x00, 0x00, 0x00},
        {0x3B, 0x67, 0xA2}, {0x7B, 0x7B, 0x7B}, {0x60, 0x60, 0x60}, {0xFF, 0xA9, 0x97}
    },
    /* THEME_AQUA */
    {
        {0xDC, 0xE8, 0xF4}, {0xFF, 0xFF, 0xFF}, {0x5A, 0x78, 0x98}, {0x14, 0x24, 0x38},
        {0x28, 0x78, 0xE0}, {0xC4, 0xD8, 0xEC}, {0x48, 0x64, 0x80}, {0xEE, 0xF6, 0xFF}
    },
    /* THEME_GLASS */
    {
        {0x1C, 0x22, 0x2C}, {0x68, 0x80, 0xA0}, {0x0A, 0x0E, 0x14}, {0xE8, 0xF0, 0xF8},
        {0x48, 0xA8, 0xFF}, {0x28, 0x32, 0x42}, {0x88, 0x98, 0xAC}, {0x38, 0x48, 0x60}
    }
};

static ULONG rgb8_to_32(UBYTE c)
{
    return ((ULONG)c * 0x01010101UL);
}

void render_free_pens(DockState *state)
{
    WORD i;
    if (!state || !state->pensAllocated || !state->screen || !GfxBase) return;

    if (GfxBase->LibNode.lib_Version >= 39 && state->screen->ViewPort.ColorMap) {
        for (i = 0; i < 8; i++) {
            if (state->pens[i] >= 0) {
                ReleasePen(state->screen->ViewPort.ColorMap, (ULONG)state->pens[i]);
                state->pens[i] = -1;
            }
        }
    }
    state->pensAllocated = FALSE;
}

void render_alloc_pens(DockState *state)
{
    const ThemePalette *pal;
    const RGB8 *cols[8];
    struct TagItem tags[2];
    WORD i;

    if (!state || !state->screen || !GfxBase) return;

    render_free_pens(state);

    pal = &g_palettes[state->cfg.theme < THEME_COUNT ? state->cfg.theme : THEME_WB32];
    cols[0] = &pal->bg;
    cols[1] = &pal->light;
    cols[2] = &pal->dark;
    cols[3] = &pal->text;
    cols[4] = &pal->accent;
    cols[5] = &pal->well;
    cols[6] = &pal->muted;
    cols[7] = &pal->glass;

    if (GfxBase->LibNode.lib_Version >= 39 && state->screen->ViewPort.ColorMap) {
        tags[0].ti_Tag  = OBP_Precision;
        tags[0].ti_Data = PRECISION_IMAGE;
        tags[1].ti_Tag  = TAG_DONE;
        tags[1].ti_Data = 0;

        for (i = 0; i < 8; i++) {
            state->pens[i] = ObtainBestPenA(
                state->screen->ViewPort.ColorMap,
                rgb8_to_32(cols[i]->r),
                rgb8_to_32(cols[i]->g),
                rgb8_to_32(cols[i]->b),
                tags
            );
        }
        state->pensAllocated = TRUE;
    } else {
        /* Safe standard WB pens fallback */
        state->pens[0] = 0;
        state->pens[1] = 2;
        state->pens[2] = 1;
        state->pens[3] = 1;
        state->pens[4] = 3;
        state->pens[5] = 0;
        state->pens[6] = 1;
        state->pens[7] = 2;
    }
}

static void uint_to_str(ULONG val, char *out, ULONG outSize)
{
    char tmp[16];
    int j = 0;
    ULONG i = 0;

    if (outSize == 0) return;
    if (val == 0) {
        if (outSize > 1) {
            out[0] = '0';
            out[1] = '\0';
        } else {
            out[0] = '\0';
        }
        return;
    }
    while (val > 0 && j < 15) {
        tmp[j++] = (char)('0' + (val % 10));
        val /= 10;
    }
    while (j > 0 && i < outSize - 1) {
        out[i++] = tmp[--j];
    }
    out[i] = '\0';
}

void render_update_sysinfo(DockState *state)
{
    struct DateTime dt;
    UBYTE dateBuf[24];
    UBYTE timeBuf[24];

    if (!state) return;

    state->freeChipKB = AvailMem(MEMF_CHIP) / 1024;
    state->freeFastKB = AvailMem(MEMF_FAST) / 1024;

    DateStamp(&dt.dat_Stamp);
    dt.dat_Format  = FORMAT_DOS;
    dt.dat_Flags   = 0;
    dt.dat_StrDay  = NULL;
    dt.dat_StrDate = dateBuf;
    dt.dat_StrTime = timeBuf;
    dateBuf[0] = '\0';
    timeBuf[0] = '\0';

    if (DateToStr(&dt)) {
        dock_strlcpy(state->dateStr, (const char *)dateBuf, sizeof(state->dateStr));
        dock_strlcpy(state->timeStr, (const char *)timeBuf, sizeof(state->timeStr));
    } else {
        dock_strlcpy(state->dateStr, "05-Dec-26", sizeof(state->dateStr));
        dock_strlcpy(state->timeStr, "00:00:00", sizeof(state->timeStr));
    }
}

void render_compute_layout(DockState *state, WORD *outW, WORD *outH)
{
    WORD padX = 10;
    WORD padY = 6;
    WORD gap  = 8;
    WORD tile = state->cfg.iconSize;
    WORD topReserve = state->cfg.hoverZoom + 12; /* Space for hover zoom + label */
    WORD botReserve = 8;                         /* Active dot + bevel */
    WORD widgetW = 0;
    WORD totalW;
    WORD totalH;
    WORD curX;
    WORD i;

    if (state->cfg.showClock || state->cfg.showSysInfo) {
        widgetW = 136;
    }

    totalW = padX * 2 + (state->itemCount > 0 ? (state->itemCount * tile + (state->itemCount - 1) * gap) : tile);
    if (widgetW > 0) {
        totalW += gap + 2 + gap + widgetW;
    }
    if (totalW < 220) totalW = 220;

    totalH = topReserve + tile + botReserve + padY;

    if (state->screen && totalW > state->screen->Width - 16) {
        totalW = state->screen->Width - 16;
    }

    curX = padX;
    for (i = 0; i < state->itemCount; i++) {
        state->items[i].x = curX;
        state->items[i].y = topReserve;
        state->items[i].w = tile;
        state->items[i].h = tile;
        curX += tile + gap;
    }

    if (outW) *outW = totalW;
    if (outH) *outH = totalH;
}

static void draw_bevel_box(struct RastPort *rp, WORD x1, WORD y1, WORD x2, WORD y2,
                           LONG lightPen, LONG darkPen)
{
    SetAPen(rp, lightPen);
    Move(rp, x1, y2);
    Draw(rp, x1, y1);
    Draw(rp, x2, y1);

    SetAPen(rp, darkPen);
    Move(rp, x2, y1 + 1);
    Draw(rp, x2, y2);
    Draw(rp, x1 + 1, y2);
}

static void draw_text_at(struct RastPort *rp, WORD x, WORD y, const char *str, LONG pen)
{
    if (!str || !str[0]) return;
    SetAPen(rp, pen);
    Move(rp, x, y);
    Text(rp, (CONST_STRPTR)str, strlen(str));
}

void render_dock(DockState *state)
{
    struct RastPort *rp;
    WORD w, h;
    WORD i;
    LONG penBg, penLight, penDark, penText, penAccent, penWell, penMuted, penGlass;

    if (!state || !state->win) return;

    rp = state->win->RPort;
    w  = state->win->Width;
    h  = state->win->Height;

    penBg     = state->pens[0] >= 0 ? state->pens[0] : 0;
    penLight  = state->pens[1] >= 0 ? state->pens[1] : 2;
    penDark   = state->pens[2] >= 0 ? state->pens[2] : 1;
    penText   = state->pens[3] >= 0 ? state->pens[3] : 1;
    penAccent = state->pens[4] >= 0 ? state->pens[4] : 3;
    penWell   = state->pens[5] >= 0 ? state->pens[5] : 0;
    penMuted  = state->pens[6] >= 0 ? state->pens[6] : 1;
    penGlass  = state->pens[7] >= 0 ? state->pens[7] : 2;

    SetDrMd(rp, JAM1);

    /* Try Maggie 3D hardware-accelerated dock background first */
    if (!maggie_render_dock_bg(state, rp, w, h)) {
        /* Software / RTG graphics.library dock background */
        SetAPen(rp, penBg);
        RectFill(rp, 0, 0, w - 1, h - 1);

        /* Top glass highlight strip */
        SetAPen(rp, penGlass);
        RectFill(rp, 1, 1, w - 2, 4);

        /* Outer bevel */
        draw_bevel_box(rp, 0, 0, w - 1, h - 1, penLight, penDark);
    }

    /* Render each dock item */
    for (i = 0; i < state->itemCount; i++) {
        DockItem *item = &state->items[i];
        BOOL hovered = (i == state->hoverIndex);
        WORD zoom = hovered ? state->cfg.hoverZoom : 0;
        WORD drawX = item->x;
        WORD drawY = item->y - zoom;

        /* Optional Maggie 3D hover glow */
        if (hovered) {
            if (!maggie_render_hover_fx(state, rp, drawX, drawY, item->w, zoom)) {
                SetAPen(rp, penWell);
                RectFill(rp, drawX - 2, drawY - 2, drawX + item->w + 1, drawY + item->h + 1);
                draw_bevel_box(rp, drawX - 2, drawY - 2, drawX + item->w + 1, drawY + item->h + 1,
                               penAccent, penDark);
            }
        } else {
            SetAPen(rp, penWell);
            RectFill(rp, drawX, drawY, drawX + item->w - 1, drawY + item->h - 1);
        }

        icons_draw_item(state, rp, i, drawX, drawY, item->w, hovered);

        /* Active/running indicator dot below tile */
        if (item->running || state->activeIndex == i) {
            WORD dotX = item->x + item->w / 2;
            WORD dotY = item->y + item->h + 3;
            SetAPen(rp, penAccent);
            RectFill(rp, dotX - 3, dotY, dotX + 3, dotY + 2);
        }

        /* Tooltip label above hovered icon */
        if (hovered && state->cfg.showLabels) {
            WORD lblX = item->x;
            WORD lblY = 11;
            draw_text_at(rp, lblX, lblY, item->name, penText);
        }
    }

    /* Right-side Clock & SysInfo widget */
    if (state->cfg.showClock || state->cfg.showSysInfo) {
        WORD wx = w - 144;
        WORD wy = 6;
        WORD ww = 136;
        WORD wh = h - 12;
        char lineBuf[32];
        char numBuf[16];

        /* Vertical separator */
        SetAPen(rp, penDark);
        Move(rp, wx - 6, 6);
        Draw(rp, wx - 6, h - 7);
        SetAPen(rp, penLight);
        Move(rp, wx - 5, 6);
        Draw(rp, wx - 5, h - 7);

        /* Widget well */
        SetAPen(rp, penWell);
        RectFill(rp, wx, wy, wx + ww - 1, wy + wh - 1);
        draw_bevel_box(rp, wx, wy, wx + ww - 1, wy + wh - 1, penDark, penLight);

        if (state->cfg.showClock) {
            draw_text_at(rp, wx + 6, wy + 13, state->timeStr, penText);
            draw_text_at(rp, wx + 6, wy + 24, state->dateStr, penMuted);
        }

        if (state->cfg.showSysInfo) {
            dock_strlcpy(lineBuf, "C:", sizeof(lineBuf));
            uint_to_str(state->freeChipKB, numBuf, sizeof(numBuf));
            strncat(lineBuf, numBuf, sizeof(lineBuf) - strlen(lineBuf) - 1);
            strncat(lineBuf, "K F:", sizeof(lineBuf) - strlen(lineBuf) - 1);
            if (state->freeFastKB >= 1024) {
                uint_to_str(state->freeFastKB / 1024, numBuf, sizeof(numBuf));
                strncat(lineBuf, numBuf, sizeof(lineBuf) - strlen(lineBuf) - 1);
                strncat(lineBuf, "M", sizeof(lineBuf) - strlen(lineBuf) - 1);
            } else {
                uint_to_str(state->freeFastKB, numBuf, sizeof(numBuf));
                strncat(lineBuf, numBuf, sizeof(lineBuf) - strlen(lineBuf) - 1);
                strncat(lineBuf, "K", sizeof(lineBuf) - strlen(lineBuf) - 1);
            }
            draw_text_at(rp, wx + 6, wy + 37, lineBuf, penAccent);
            draw_text_at(rp, wx + 6, wy + 48, state->cpuLabel, penText);
        }
    }
}

WORD render_hit_test(const DockState *state, WORD mx, WORD my)
{
    WORD i;
    if (!state) return -1;

    for (i = 0; i < state->itemCount; i++) {
        const DockItem *item = &state->items[i];
        WORD topY = item->y - state->cfg.hoverZoom;
        if (mx >= item->x && mx < item->x + item->w &&
            my >= topY && my < item->y + item->h + 4) {
            return i;
        }
    }
    return -1;
}
