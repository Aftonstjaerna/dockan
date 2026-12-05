#ifndef DOCKAN_H
#define DOCKAN_H

#include <exec/types.h>
#include <exec/lists.h>
#include <exec/nodes.h>
#include <exec/memory.h>
#include <exec/execbase.h>
#include <dos/dos.h>
#include <intuition/intuition.h>
#include <intuition/screens.h>
#include <graphics/gfx.h>
#include <graphics/rastport.h>
#include <workbench/workbench.h>
#include <workbench/icon.h>
#include <libraries/gadtools.h>

/* Embedded AmigaOS version string */
#define DOCKAN_VER_STRING "$VER: Dockan 2.0 (05.12.2026) Amiga 68080/V4"
#define DOCKAN_APP_NAME   "Dockan"
#define DOCKAN_PREFS_PATH "PROGDIR:Dockan.prefs"

#define MAX_DOCK_ITEMS    24
#define MAX_PATH_LEN      256
#define MAX_NAME_LEN      64
#define MAX_VER_LEN       128
#define MAX_TOOLTYPES_LEN 512

/* Workbench / OS generation detected at runtime */
typedef enum {
    WB_OS_31 = 0,   /* Exec v39/v40, Icon/WB < 44 */
    WB_OS_39 = 1,   /* Icon/WB v44-v46 (OS 3.5 / 3.9 GlowIcons) */
    WB_OS_32 = 2    /* Exec/Icon/WB v47+ (AmigaOS 3.2) */
} DockOSLevel;

/* Supported visual themes */
typedef enum {
    THEME_WB31 = 0,
    THEME_WB32,
    THEME_OS39_GLOW,
    THEME_MAGICWB,
    THEME_AQUA,
    THEME_GLASS,
    THEME_COUNT
} DockTheme;

/* Single item pinned or shown in the dock */
typedef struct {
    char  name[MAX_NAME_LEN];
    char  path[MAX_PATH_LEN];
    BOOL  pinned;
    BOOL  running;
    struct DiskObject *diskObj;
    ULONG iconType;
    ULONG stackSize;
    ULONG fileSize;
    char  verString[MAX_VER_LEN];
    char  toolTypes[MAX_TOOLTYPES_LEN];
    /* Layout bounds inside dock window */
    WORD  x;
    WORD  y;
    WORD  w;
    WORD  h;
} DockItem;

/* User configuration loaded from PROGDIR:Dockan.prefs */
typedef struct {
    DockTheme theme;
    WORD      iconSize;      /* Base tile size: 32, 40, 48 */
    WORD      hoverZoom;     /* Extra pixels on hover: 0..16 */
    WORD      bottomMargin;  /* Pixels from bottom of screen */
    BOOL      useMaggie;     /* Enable Maggie 3D if Vampire V4 detected */
    BOOL      showClock;     /* Show clock/date widget */
    BOOL      showSysInfo;   /* Show Chip/Fast RAM & CPU widget */
    BOOL      showLabels;    /* Show hovered item label tooltip */
} DockConfig;

/* Runtime state */
typedef struct {
    struct Screen     *screen;
    struct Window     *win;
    struct MsgPort    *appPort;
    struct AppWindow  *appWin;
    APTR               visualInfo;
    struct Menu       *popupMenu;

    DockOSLevel        osLevel;
    BOOL               isRTG;
    BOOL               isVampire;
    BOOL               maggieActive;
    UWORD              screenDepth;

    DockConfig         cfg;
    DockItem           items[MAX_DOCK_ITEMS];
    WORD               itemCount;
    WORD               hoverIndex;
    WORD               activeIndex;
    BOOL               running;

    /* System info cache updated on tick */
    ULONG              freeChipKB;
    ULONG              freeFastKB;
    char               timeStr[16];
    char               dateStr[20];
    char               cpuLabel[24];

    /* Allocated pens for current theme (-1 if unallocated) */
    LONG               pens[8];
    BOOL               pensAllocated;
} DockState;

/* Global library bases opened in main.c */
extern struct ExecBase      *SysBase;
extern struct DosLibrary    *DOSBase;
extern struct IntuitionBase *IntuitionBase;
extern struct GfxBase       *GfxBase;
extern struct Library       *GadToolsBase;
extern struct Library       *IconBase;
extern struct Library       *WorkbenchBase;
extern struct Library       *UtilityBase;
extern struct Library       *DataTypesBase;
extern struct Library       *CyberGfxBase;
extern struct Library       *MaggieBase;

/* Safe string copy helper */
void dock_strlcpy(char *dst, const char *src, ULONG size);

#endif /* DOCKAN_H */
