"""Package the desktop-only Savor build with an offline Windows installer."""
import subprocess, hashlib, base64, zipfile, json
from pathlib import Path
subprocess.run(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "updates/release.ps1", "Build"], check=True)
cache = Path('.cache')
nsis = cache/'nsis.7z'
assert base64.b64encode(hashlib.sha512(nsis.read_bytes()).digest()).decode()=='VKMiizYdmNdJOWpRGz4trl4lD++BvYP2irAXpMilheUP0pc93iKlWAoP843Vlraj8YG19CVn0j+dCo/hURz9+Q=='
pkg=json.loads(Path('package.json').read_text())
archive=cache/('electron-v'+pkg['devDependencies']['electron']+'-win32-x64.zip')
digest=hashlib.sha256(archive.read_bytes()).hexdigest()
assert any(line.startswith(digest+' ') and line.endswith(archive.name) for line in (cache/'SHASUMS256.txt').read_text().splitlines())
app=cache/'Savor'
if not (app/'Savor.exe').exists():
    with zipfile.ZipFile(archive) as z:
        z.extractall(app)
    (app/'electron.exe').rename(app/'Savor.exe')
    (app/'resources/default_app.asar').unlink(missing_ok=True)
subprocess.run(['node','tools/stage.cjs'],check=True)
with zipfile.ZipFile(archive) as z:
    allowed={k for k in z.namelist() if not k.endswith('/')} | {'Savor.exe'}
    for f in app.rglob('*'):
        rel=f.relative_to(app).as_posix()
        if f.is_file() and rel not in allowed and not rel.startswith('resources/app/'):
            raise ValueError('Unexpected file in Windows package: '+rel)
    for k in z.namelist():
        if k.endswith('/') or k=='resources/default_app.asar':continue
        file = app/('Savor.exe' if k=='electron.exe' else k)
        assert file.read_bytes()==z.read(k)
lines=[]
for f in sorted(app.rglob('*'),reverse=True):
    rel=str(f.relative_to(app))
    if rel=='Savor.exe':continue
    op='RMDir' if f.is_dir() else 'Delete'
    lines.append(f'{op} "$INSTDIR\\{rel}"')
(cache/'remove-installed.nsh').write_text('\n'.join(lines)+'\n')
target=Path("dist/v2/Savor-Windows-x64-Setup.exe").resolve()
subprocess.run([cache/'nsis/makensis.exe','/V3','/DROOT='+str(Path.cwd()),'/DAPP_DIR='+str(app.resolve()),'/DOUT_FILE='+str(target),'/DVERSION='+pkg['version'],'tools/installer.nsi'],check=True)
print('Windows setup',target.stat().st_size)
