"""The app as a Windows program: its own Edge window, one icon, and the server that lives as long as the window."""
import ctypes
from ctypes import wintypes
import os
from pathlib import Path
import subprocess
import sys
import time
import uuid
import webbrowser

BASE = Path(__file__).resolve().parent
NAME = 'English Academy'
APP_ID = 'EnglishAcademy.Tutor'  # joins the window, the icon and a pinned icon into one button on the taskbar
ICON = BASE/'web/academy.ico'
START = 40  # seconds that Edge may take to show the window


def command():
    """The program and its arguments. pythonw has no console window."""
    exe = Path(sys.executable).with_name('pythonw.exe')
    return str(exe if exe.exists() else sys.executable), f'-B "{BASE/"academy.py"}" --open'


# The few Windows interfaces that have no plain function.

class GUID(ctypes.Structure):
    _fields_ = [('raw', ctypes.c_ubyte*16)]

    def __init__(self, text):
        super().__init__((ctypes.c_ubyte*16)(*uuid.UUID(text).bytes_le))


class Key(ctypes.Structure):
    _fields_ = [('group', GUID), ('number', wintypes.DWORD)]


class Text(ctypes.Structure):  # PROPVARIANT with a string
    _fields_ = [('kind', wintypes.USHORT), ('gap', wintypes.USHORT*3), ('text', wintypes.LPWSTR), ('rest', ctypes.c_void_p)]


STORE = '886d8eeb-8cf2-4446-8d02-cdba1dbdcf99'


def call(item, number, *args):
    """Method number of a COM object. Raises OSError when it fails."""
    kinds = [ctypes.c_void_p if isinstance(a, ctypes._Pointer) or 'CArgObject' in type(a).__name__ else ctypes.c_wchar_p if isinstance(a, str) else ctypes.c_int
             for a in args]
    table = ctypes.cast(item, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p))).contents
    ctypes.WINFUNCTYPE(ctypes.HRESULT, ctypes.c_void_p, *kinds)(table[number])(item, *args)


def release(item):
    table = ctypes.cast(item, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p))).contents
    ctypes.WINFUNCTYPE(ctypes.c_ulong, ctypes.c_void_p)(table[2])(item)


def cast_to(item, kind):
    found = ctypes.c_void_p()
    call(item, 0, ctypes.byref(GUID(kind)), ctypes.byref(found))
    return found


def describe(store, values):
    """Taskbar properties of a window or a shortcut."""
    for number, value in values.items():
        call(store, 6, ctypes.byref(Key(GUID('9f4c2855-9f79-4b39-a8d0-e1d42de1d5f3'), number)), ctypes.byref(Text(31, (0, 0, 0), value, None)))
    call(store, 7)


# The window

user = ctypes.WinDLL('user32', use_last_error=True)
user.GetPropW.restype = wintypes.HANDLE
user.GetPropW.argtypes = [wintypes.HWND, wintypes.LPCWSTR]
user.SetPropW.argtypes = [wintypes.HWND, wintypes.LPCWSTR, wintypes.HANDLE]
user.PostMessageW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
for name in ('IsIconic', 'SetForegroundWindow'):
    getattr(user, name).argtypes = [wintypes.HWND]
user.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
VISIT = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
user.EnumWindows.argtypes = [VISIT, wintypes.LPARAM]
user.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
user.GetWindowTextW.argtypes = user.GetClassNameW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]


def mark(origin):
    return 'EnglishAcademy ' + origin


def windows(origin):
    """Open windows of the app at this address."""
    found = []

    def visit(window, _):
        if user.GetPropW(window, mark(origin)):
            found.append(window)
        return True
    user.EnumWindows(VISIT(visit), 0)
    return found


def adopt(origin, edge):
    """Mark a new window of the app and give it the name and the icon on the taskbar."""
    def visit(window, _):
        text = ctypes.create_unicode_buffer(200)
        user.GetClassNameW(window, text, 200)
        if not text.value.startswith('Chrome_WidgetWin') or user.GetPropW(window, mark(origin)):
            return True
        user.GetWindowTextW(window, text, 200)
        owner = wintypes.DWORD()
        user.GetWindowThreadProcessId(window, ctypes.byref(owner))
        # Edge hands the window over when it still runs with this profile. Then only the title tells.
        if text.value == NAME and (owner.value == edge.pid or edge.poll() is not None):
            user.SetPropW(window, mark(origin), 1)
            try:
                store = ctypes.c_void_p()
                ctypes.oledll.shell32.SHGetPropertyStoreForWindow(wintypes.HWND(window), ctypes.byref(GUID(STORE)), ctypes.byref(store))
                exe, args = command()
                describe(store, {5: APP_ID, 2: f'"{exe}" {args}', 4: NAME, 3: f'{ICON},0'})
                release(store)
            except OSError:
                pass  # only the look of the taskbar depends on it
        return True
    user.EnumWindows(VISIT(visit), 0)


def focus(origin):
    """Bring the open window to the front."""
    for window in windows(origin):
        if user.IsIconic(window):
            user.ShowWindow(window, 9)
        user.SetForegroundWindow(window)
        return True
    return False


def close(origin):
    for window in windows(origin):
        user.PostMessageW(window, 16, 0, 0)


def edge_path():
    import winreg
    for root in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
        try:
            path = winreg.QueryValue(root, r'SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe')
            if Path(path).is_file():
                return path
        except OSError:
            pass


def open_window(origin, home):
    """Edge without tabs and address bar. Its own profile makes the window independent of the browser."""
    path, profile = edge_path(), Path(home)/'window'
    if not path:
        webbrowser.open(origin)
        return None
    size = [] if profile.exists() else ['--start-maximized']
    return subprocess.Popen([path, '--app='+origin, f'--user-data-dir={profile}', '--no-first-run', '--no-default-browser-check',
                             '--disable-background-mode', '--disable-features=Translate', *size, *os.environ.get('ACADEMY_EDGE', '').split()])


def run(origin, home, state, stop):
    """Open the window and stop the server when the learner has closed it."""
    ctypes.windll.ole32.CoInitialize(None)
    state['window'] = True
    try:
        edge = open_window(origin, home)
    except OSError:
        webbrowser.open(origin)
        edge = None
    limit = time.monotonic()+START
    while edge and not windows(origin) and time.monotonic() < limit:
        time.sleep(.2)
        adopt(origin, edge)
    if not windows(origin):
        if edge:
            webbrowser.open(origin)
        state['window'] = False  # an ordinary browser tab: only the power button closes the app
        return
    missing = 0
    while missing < 4:
        time.sleep(.4)
        adopt(origin, edge)
        missing = 0 if windows(origin) else missing+1
    stop()


# The icons

def known_folder(ident):
    path = ctypes.c_wchar_p()
    ctypes.oledll.shell32.SHGetKnownFolderPath(ctypes.byref(GUID(ident)), 0, None, ctypes.byref(path))
    value = Path(path.value)
    ctypes.windll.ole32.CoTaskMemFree(path)
    return value


def shortcut(path):
    link = ctypes.c_void_p()
    ctypes.oledll.ole32.CoCreateInstance(ctypes.byref(GUID('00021401-0000-0000-c000-000000000046')), None, 1,
                                         ctypes.byref(GUID('000214f9-0000-0000-c000-000000000046')), ctypes.byref(link))
    exe, args = command()
    call(link, 20, exe)
    call(link, 11, args)
    call(link, 9, str(BASE))
    call(link, 7, 'Language lessons with Sam')
    call(link, 17, str(ICON), 0)
    store = cast_to(link, STORE)
    describe(store, {5: APP_ID})
    file = cast_to(link, '0000010b-0000-0000-c000-000000000046')
    call(file, 6, str(path), 1)
    for item in (file, store, link):
        release(item)


def install(folders=None):
    """The icon in the app folder, on the desktop and in the Start menu. Repeating it repairs them after the folder has moved."""
    ctypes.windll.ole32.CoInitialize(None)
    if folders is None:
        folders = [BASE.parent, known_folder('b4bfcc3a-db2c-424c-b029-7fe99a87c641'), known_folder('a77f5d77-2e2b-44c3-a6a2-aba601054a51')]
    made = []
    for folder in folders:
        try:
            shortcut(folder/(NAME+'.lnk'))
            made.append(folder)
        except OSError as problem:
            print('One icon could not be created:', type(problem).__name__)  # the console may not know the letters of a path
    return made


if __name__ == '__main__':
    sys.exit(not install([Path(p) for p in sys.argv[1:]] or None))
