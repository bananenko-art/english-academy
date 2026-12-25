"""The app as a program in a real Edge window, with a profile and a port of its own. Windows appear on the screen for a moment."""
import ctypes
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import urllib.request

sys.path.insert(0, str(Path(__file__).resolve().parent))
import desktop

ORIGIN = 'http://127.0.0.1:18797'
START = [str(Path(sys.executable).with_name('pythonw.exe')), '-B', str(desktop.BASE/'academy.py'), '--open']


def wait(ready, limit, what):
    begin = time.monotonic()
    while not ready():
        assert time.monotonic()-begin < limit, what
        time.sleep(.1)
    return round(time.monotonic()-begin, 1)


def health():
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(ORIGIN+'/health', timeout=2) as reply:
            return json.load(reply)
    except OSError:
        return {}


def test(home):
    env = dict(os.environ, ACADEMY_HOME=home, ACADEMY_PORT='18797')
    count = lambda: len(desktop.windows(ORIGIN))
    launch = lambda: subprocess.Popen(START, env=env)
    app = launch()
    try:
        print('window after', wait(lambda: count() == 1, 40, 'no window'), 's')
        assert health()['window']
        time.sleep(3)
        for state in ('open', 'minimised'):
            if state == 'minimised':
                desktop.user.ShowWindow(desktop.windows(ORIGIN)[0], 6)
                time.sleep(.5)
            wait(lambda: launch().wait(15) == 0, 16, 'second start hangs')
            assert count() == 1 and not desktop.user.IsIconic(desktop.windows(ORIGIN)[0]), state
        desktop.close(ORIGIN)
        time.sleep(.2)
        again = launch()  # at once, while the first one is still closing
        print('closed after', wait(lambda: app.poll() is not None, 20, 'the server stays'), 's')
        app = again
        print('open again after', wait(lambda: count() == 1, 40, 'no second window'), 's')
        twice = [launch(), launch()]
        assert [p.wait(30) for p in twice] == [0, 0] and count() == 1
        if len(sys.argv) > 1:
            time.sleep(4)
            subprocess.run(sys.argv[1:], check=True, env=env)
        desktop.close(ORIGIN)
        wait(lambda: app.poll() is not None, 20, 'the server stays')
        assert not health() and not count()
        print('Window checks OK')
    finally:
        desktop.close(ORIGIN)
        if app.poll() is None:
            app.kill()
        time.sleep(1)


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        test(folder)
