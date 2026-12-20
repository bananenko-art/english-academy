"""Build the Windows x64 archive from a local CPython installation."""
from importlib import metadata
from pathlib import Path
import sys
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
PY = Path(sys.base_prefix)
SITE = PY/'Lib'/'site-packages'
RUNTIME = Path('app/runtime')
ARCHIVE = ROOT/'English-Academy-1.4-Windows-x64.zip'
PACKAGES = ('openpyxl','et_xmlfile','python-docx','lxml','typing_extensions',
            'cryptography','cffi','pycparser')

def build():
    if sys.platform!='win32' or sys.version_info[:2]!=(3,12) or sys.maxsize<=2**32:
        raise RuntimeError('Use Windows x64 CPython 3.12')
    with ZipFile(ARCHIVE,'w',ZIP_DEFLATED,compresslevel=6) as z:
        for name in ('Запустить English Academy.cmd','Transfer to another PC.txt',
                     'Getting started.docx'):
            z.write(ROOT/name,name)
        for name in ('academy.py','folders.py','guide.py','lesson_start.py','live.py',
                     'voices.json','office.py','plan.py','providers.py','tutor.py','welcome.py','picker.ps1',
                     'recognize.ps1','requirements.txt','Lucide-LICENSE.txt','web/index.html',
                     'web/style.css','web/fox.svg','web/icons.js','web/live.js','web/trainer.js','web/main.js',
                     'web/mic.js','web/seed.js','web/voice.js'):
            z.write(ROOT/'app'/name,'app/'+name)
        for name in ('python.exe','pythonw.exe','python3.dll','python312.dll','LICENSE.txt',
                     'vcruntime140.dll','vcruntime140_1.dll'):
            z.write(PY/name,RUNTIME/name)
        z.writestr('app/runtime/python312._pth','.\nDLLs\nLib\npkgs\n..\n')
        # This CPython distribution loads an explicit CA distrust list on SSLContext creation.
        policy=PY/'Lib/codex-rejected-cas.pem'
        if policy.exists():
            z.write(policy,RUNTIME/'Lib'/policy.name)
        for f in (PY/'DLLs').iterdir():
            if f.suffix in ('.dll','.pyd') and not f.name.startswith(('_test','_tkinter','tk86','tcl86')):
                z.write(f,RUNTIME/'DLLs'/f.name)
        for f in (PY/'Lib').rglob('*.py'):
            rel=f.relative_to(PY/'Lib')
            if rel.parts[0] not in {'site-packages','ensurepip','idlelib','tkinter','turtledemo','venv'}:
                z.write(f,RUNTIME/'Lib'/rel)
        for package in PACKAGES:
            dist=metadata.distribution(package)
            for item in dist.files:
                f=Path(item.locate()).resolve()
                if not f.is_relative_to(SITE) or f.suffix in ('.pyc','.pyo') or f.name=='direct_url.json':
                    continue
                rel=f.relative_to(SITE)
                if rel.parts[:2]==('lxml','isoschematron'): continue
                z.write(f,RUNTIME/'pkgs'/rel)
    print(ARCHIVE.name,ARCHIVE.stat().st_size)

def build_runtime():
    """Package only the runtime for offline first launch from GitHub source ZIPs."""
    import hashlib
    target=ROOT/'runtime-win-x64.zip'
    with ZipFile(ARCHIVE) as src, ZipFile(target,'w',ZIP_DEFLATED,compresslevel=6) as out:
        for name in src.namelist():
            if name.startswith('app/runtime/'):
                out.writestr(name.removeprefix('app/runtime/'),src.read(name))
    print(target.name,hashlib.sha256(target.read_bytes()).hexdigest())

if __name__=='__main__':
    build()
    if '--runtime' in sys.argv: build_runtime()
