#ifndef DOCKAN_CONFIG_H
#define DOCKAN_CONFIG_H

#include "dockan.h"

void config_set_defaults(DockConfig *cfg);
BOOL config_load(DockState *state, const char *path);
BOOL config_save(const DockState *state, const char *path);
const char *config_theme_name(DockTheme theme);
DockTheme config_parse_theme(const char *name);

#endif /* DOCKAN_CONFIG_H */
