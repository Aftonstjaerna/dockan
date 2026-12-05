#ifndef DOCKAN_MENU_INFO_H
#define DOCKAN_MENU_INFO_H

#include "dockan.h"

BOOL menu_setup(DockState *state);
void menu_cleanup(DockState *state);
void menu_handle_pick(DockState *state, UWORD menuNumber, WORD contextItem);
void menu_show_item_info(DockState *state, WORD index);

#endif /* DOCKAN_MENU_INFO_H */
