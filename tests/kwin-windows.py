"""Independent GTK windows for the isolated KWin smoke session."""
from pathlib import Path
import os
import gi
gi.require_version('Gtk', '3.0')
from gi.repository import GLib, Gtk

windows = []


def create_window(number):
    window = Gtk.Window(title=f'Canvas fixture {number}')
    window.set_default_size(360, 180)
    window.show_all()
    windows.append(window)

def open_if_requested():
    if not (Path(os.environ['XDG_RUNTIME_DIR']) / 'open-window').exists():
        return True
    create_window(13)
    return False


for number in range(13):
    create_window(number)
windows[0].iconify()
GLib.timeout_add(100, open_if_requested)
Gtk.main()
