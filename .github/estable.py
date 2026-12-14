"""Refresh the download panel exclusively from GitHub's published latest release."""
import os, re, json, subprocess
from pathlib import Path
from urllib.parse import unquote
repo=os.environ['GITHUB_REPOSITORY']
base='https://github.com/'+repo
release=json.loads(subprocess.check_output(['gh','api','repos/'+repo+'/releases/latest']))
tag=release['tag_name']
if not re.fullmatch(r'v\d+\.\d+(?:\.\d+)?',tag) or release['draft'] or release['prerelease']:
    raise SystemExit('Se requiere una versión estable')
formats={'apk':'APK','exe':'EXE','deb':'DEB','rpm':'RPM','appimage':'AppImage'}
links={}
for item in release['assets']:
    ext=item['name'].split('.')[-1].lower()
    url=item['browser_download_url']
    if ext not in formats or not url.startswith(base+'/releases/download/'+tag+'/'):continue
    if item['state']!='uploaded' or item['size']<=0:continue
    if re.search('compatibilidad|unsigned|debug|preview',item['name'],re.I):continue
    if ext in links:raise ValueError('Más de un instalador de '+ext)
    links[ext]=url
if set(links)!=set(formats):raise ValueError('Faltan instaladores. Se conserva la ficha anterior.')
panel='**[Última versión estable · '+tag+']('+base+'/releases/latest)**\n\n'+' · '.join('['+label+']('+links[ext]+')' for ext,label in formats.items())
p=Path('README.md')
text=p.read_text()
begin,end='<!-- inicio estable -->','<!-- fin estable -->'
if begin not in text or end not in text:raise ValueError('Falta el panel de descargas')
text=text.split(begin)[0]+begin+'\n'+panel+'\n'+end+text.split(end,1)[1]
def direct(match):
    label,url=match.groups()
    if not url.startswith((base+'/', 'https://ivory37goku.github.io/'+repo.split('/')[1]+'/')):return match[0]
    ext=url.split('.')[-1].lower()
    if ext not in formats:return match[0]
    if re.search(r'\d+\.\d+',label):label=formats[ext]+' · '+tag
    return '['+label+']('+links[ext]+')'
text=re.sub(r'\[([^\]]+)\]\((https://[^)]+)\)',direct,text)
text=re.sub('## Descargas por plataforma · [0-9.]+','## Descargas por plataforma · '+tag[1:], text)
p.write_text(text)
