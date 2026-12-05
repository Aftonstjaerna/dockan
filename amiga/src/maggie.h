#ifndef DOCKAN_MAGGIE_H
#define DOCKAN_MAGGIE_H

#include "dockan.h"

/* Detect Apollo Vampire V4 and Maggie 3D safely without touching raw HW on non-V4 */
BOOL maggie_detect_vampire(DockState *state);
BOOL maggie_init(DockState *state);
void maggie_shutdown(DockState *state);

/* Hardware-accelerated dock effects via Maggie 3D when active */
BOOL maggie_render_dock_bg(DockState *state, struct RastPort *rp,
                           WORD w, WORD h);
BOOL maggie_render_hover_fx(DockState *state, struct RastPort *rp,
                            WORD x, WORD y, WORD size, WORD zoom);

#endif /* DOCKAN_MAGGIE_H */
