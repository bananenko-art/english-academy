"""Folder selection for the local Windows UI. Browsing is read-only."""
import os
import stat
from pathlib import Path
from providers import Problem


def shortcuts():
    home=Path.home()
    paths={'documents':home/'Documents','desktop':home/'Desktop'}
    # Windows may have redirected both locations into OneDrive.
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER,
                r'Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders') as key:
            for name,value in [('desktop','Desktop'),('documents','Personal')]:
                try: paths[name]=Path(os.path.expandvars(winreg.QueryValueEx(key,value)[0]))
                except OSError: pass
    except (ImportError,OSError): pass
    if os.getenv('OneDrive'): paths['cloud']=Path(os.environ['OneDrive'])
    paths['home']=home
    items=[dict(kind=name,path=str(p)) for name,p in paths.items() if p.is_absolute() and len(p.drive)==2]
    for drive in os.listdrives():
        items.append(dict(kind='drive',path=drive))
    return items


def directory(value):
    if not isinstance(value,str) or not value.strip() or '\0' in value: raise Problem('FOLDER_PATH')
    p=Path(value.strip().strip('"'))
    # Only ordinary absolute drive paths, including drive letters mapped by the user.
    if not p.is_absolute() or len(p.drive)!=2 or ':' in str(p)[2:]: raise Problem('FOLDER_PATH')
    try:
        resolved=p.resolve(strict=True)
        if len(resolved.drive)!=2 or not resolved.is_dir(): raise Problem('FOLDER_PATH')
        return resolved
    except PermissionError: raise Problem('FOLDER_READ')
    except (OSError,ValueError,RuntimeError): raise Problem('FOLDER_PATH')


def browse(value):
    if value=='': return dict(places=shortcuts())
    current=directory(value)
    names=[]
    try:
        with os.scandir(current) as entries:
            for item in entries:
                try:
                    if not item.is_dir(): continue
                    flags=item.stat(follow_symlinks=False).st_file_attributes
                    if flags & (stat.FILE_ATTRIBUTE_HIDDEN|stat.FILE_ATTRIBUTE_SYSTEM): continue
                    item.name.encode('utf-8')
                    names.append(item.name)
                except (UnicodeError,OSError): continue
    except OSError: raise Problem('FOLDER_READ')
    return dict(path=str(current),parent=str(current.parent) if current!=current.parent else '',
                folders=sorted(names,key=str.casefold),destination=str(current/'English Academy'))

