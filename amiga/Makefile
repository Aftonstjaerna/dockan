# Dockan 2.0 AmigaOS 3.x Makefile
# Supports bebbo/amiga-gcc (m68k-amigaos-gcc) and VBCC (vc).
#
# Usage:
#   make                  -> build with m68k-amigaos-gcc (-m68080, fallback -m68060)
#   make CPU=68060        -> build for 68060 / WinUAE
#   make CPU=68020        -> build for 68020+ (WB 3.1/3.2/3.9)
#   make vbcc             -> build with VBCC (vc +aos68k)
#   make MAGGIE_SDK=1     -> enable Apollo Maggie 3D SDK headers if installed
#   make clean            -> remove build artifacts

TARGET   = Dockan
SRCDIR   = src
OBJDIR   = build

SRCS     = $(SRCDIR)/main.c \
           $(SRCDIR)/config.c \
           $(SRCDIR)/icons.c \
           $(SRCDIR)/maggie.c \
           $(SRCDIR)/render.c \
           $(SRCDIR)/menu_info.c

OBJS     = $(OBJDIR)/main.o \
           $(OBJDIR)/config.o \
           $(OBJDIR)/icons.o \
           $(OBJDIR)/maggie.o \
           $(OBJDIR)/render.o \
           $(OBJDIR)/menu_info.o

# Compiler selection
GCC      = m68k-amigaos-gcc
VC       = vc
CPU     ?= 68080

# Detect if GCC supports -m68080; otherwise fall back to -m68060
ifeq ($(CPU),68080)
  CPU_FLAG := $(shell $(GCC) -m68080 -E -x c /dev/null >/dev/null 2>&1 && echo -m68080 || echo -m68060)
else
  CPU_FLAG := -m$(CPU)
endif

CFLAGS   = -noixemul $(CPU_FLAG) -O2 -Wall -Wextra -Wno-unused-parameter -I$(SRCDIR)
LDFLAGS  = -noixemul $(CPU_FLAG) -s

ifdef MAGGIE_SDK
  CFLAGS += -DHAVE_MAGGIE_SDK
endif

# VBCC flags (aos68k target)
VCCCFLAGS = +aos68k -cpu=$(CPU) -O2 -I$(SRCDIR) -c99
VCCLFLAGS = +aos68k -cpu=$(CPU) -lvc -lamiga

.PHONY: all vbcc clean

all: $(TARGET)

$(OBJDIR):
	mkdir -p $(OBJDIR)

$(OBJDIR)/%.o: $(SRCDIR)/%.c $(SRCDIR)/dockan.h | $(OBJDIR)
	$(GCC) $(CFLAGS) -c $< -o $@

$(TARGET): $(OBJS)
	$(GCC) $(LDFLAGS) $(OBJS) -o $(TARGET)

vbcc:
	mkdir -p $(OBJDIR)
	$(VC) $(VCCCFLAGS) $(SRCS) -o $(TARGET) $(VCCLFLAGS)

clean:
	rm -rf $(OBJDIR) $(TARGET)
