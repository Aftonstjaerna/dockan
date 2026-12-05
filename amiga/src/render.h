#ifndef DOCKAN_RENDER_H
#define DOCKAN_RENDER_H

#include "dockan.h"

void render_alloc_pens(DockState *state);
void render_free_pens(DockState *state);
void render_update_sysinfo(DockState *state);
void render_compute_layout(DockState *state, WORD *outW, WORD *outH);
void render_dock(DockState *state);
WORD render_hit_test(const DockState *state, WORD mx, WORD my);

#endif /* DOCKAN_RENDER_H */
