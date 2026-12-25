"""Test the extracted Windows release without installed Python or a real account."""
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from zipfile import ZipFile
from build_portable import ARCHIVE, ROOT

def test_copy():
    with tempfile.TemporaryDirectory(prefix='Новый ПК ',dir=ROOT/'app/tests-package') as folder:
        root=Path(folder)
        with ZipFile(ARCHIVE) as z:
            assert not any(s.endswith(('.sqlite','.db','.env','.pyc')) for s in z.namelist())
            z.extractall(root)
        app=root/'app'
        env=dict(os.environ,USERPROFILE=folder,LOCALAPPDATA=folder,ACADEMY_HOME=str(root/'profile'),
                 PATH=os.environ['SystemRoot']+'\\System32')
        assert sorted(f.name for f in root.iterdir())==['Install English Academy.cmd','Read me.docx','app']
        cmd=next(root.glob('*.cmd'))
        subprocess.run([os.environ['COMSPEC'],'/d','/c',cmd.name,'--check'],cwd=root,env=env,check=True)
        exe=app/'runtime/python.exe'
        (root/'icons').mkdir()
        subprocess.run([exe,'-B',app/'desktop.py',root/'icons'],cwd=root,env=env,check=True)
        assert (root/'icons/English Academy.lnk').stat().st_size>300
        # The child interpreter can import only the extracted runtime and the app.
        subprocess.run([exe,'-B','-c',"""
import academy, sys, threading, json, urllib.request, pathlib, ssl
assert all(pathlib.Path(p).resolve().is_relative_to(academy.BASE) for p in sys.path)
academy.init()
s=academy.route('state',{})
assert s['rev']==0 and s['state'] is None and not s['plan']['connected']
assert not s['live']['configured'] and len(s['demoGreetings'])>=8
with academy.LocalServer(('127.0.0.1',0),academy.Handler) as server:
    academy.HOST='127.0.0.1:'+str(server.server_port)
    origin='http://'+academy.HOST
    thread=threading.Thread(target=server.serve_forever,daemon=True)
    thread.start()
    try:
        local=urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with local.open(origin+'/health',timeout=5) as res: academy.check_server(json.load(res))
        with local.open(origin+'/live.js',timeout=5) as res: assert b'nextGreeting' in res.read()
        with local.open(origin+'/trainer.js',timeout=5) as res: assert b'newTrainer' in res.read()
        import content_engine
        sets=json.loads((academy.BASE/'web/lessons/index.json').read_text(encoding='utf-8'))['sets']
        for key,count in sets.items():
            for n in range(1,count+1):
                with local.open(f'{origin}/lessons/{key}-{n:02}.json',timeout=5) as res: lesson=json.load(res)
                assert not content_engine.check_lesson(lesson),(key,n)
        content_engine.load_rules()
        print('Clean profile, loopback, rules and',sum(sets.values()),'built-in lessons OK')
    finally:
        server.shutdown()
        thread.join()
"""],cwd=root,env=env,check=True)
        # Node is used by the test fixture only, to construct example course data.
        shutil.copyfile(ROOT/'app/tests.py',app/'tests.py')
        env['PATH']+=os.pathsep+str(Path(shutil.which('node')).parent)
        subprocess.run([exe,'-B',app/'tests.py'],cwd=root,env=env,check=True)

if __name__=='__main__':
    if len(sys.argv)==2:
        ARCHIVE=Path(sys.argv[1]).resolve()
    test_copy()
