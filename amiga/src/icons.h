#ifndef DOCKAN_ICONS_H
#define DOCKAN_ICONS_H

#include "dockan.h"

BOOL icons_add_item(DockState *state, const char *path, BOOL pinned);
void icons_remove_item(DockState *state, WORD index);
void icons_free_all(DockState *state);
void icons_reload_all(DockState *state);
void icons_inspect_item(DockItem *item);
BOOL icons_launch_item(DockState *state, WORD index);
void icons_draw_item(DockState *state, struct RastPort *rp, WORD index,
                     WORD x, WORD y, WORD size, BOOL hovered);
const char *icons_type_name(ULONG iconType);

#endif /* DOCKAN_ICONS_H */
