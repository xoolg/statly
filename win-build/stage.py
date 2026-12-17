from pathlib import Path
import shutil,json,hashlib
root=Path('payload')
if not (Path('../node_modules/express/package.json')).is_file():
 raise SystemExit('Run npm ci in the project root first.')
def put(origin,dest):
 (root/dest).parent.mkdir(parents=True,exist_ok=True)
 shutil.copyfile(origin,root/dest)
for name in ['server.js','providers.js','package.json','public/app.js','public/index.html','public/mark.svg','public/statly-public.txt','public/data.js','public/review.js','public/style.css','public/libsyn.js','public/spotify.js']:
 put('../'+name,name)
for name in ['node.exe','LICENSE-Node.txt']:
 put('cache/'+name,name)
assert hashlib.sha256((root/'node.exe').read_bytes()).hexdigest()=='48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e'
put('src/desktop.mjs','desktop.mjs')
if Path('src/Prvni-kroky.html').is_file(): put('src/Prvni-kroky.html','Prvni-kroky.html')
for file in Path('../node_modules').rglob('*'):
 if not file.is_file() or file.is_symlink():continue
 path=file.relative_to('..')
 if file.name.lower().startswith(('license','licence','copying','notice')):put(file,path);continue
 if path.parts[1] in ('lucide','papaparse','@fontsource-variable'):
  if file.name in ('lucide.min.js','papaparse.min.js','inter-latin-wght-normal.woff2','inter-latin-ext-wght-normal.woff2','package.json'):put(file,path)
  continue
 if any(n in ('test','tests','example','examples','benchmarks','benchmark','coverage','.github') for n in path.parts[2:]):continue
 if file.name.startswith('.') or file.suffix not in ('.js','.json','.cjs','.mjs'):continue
 put(file,path)
p=root/'public/app.js'
p.write_text(p.read_text().replace('Ctrl + V (Mac ⌘ V)','Ctrl + V').replace('Ukončete Statly v Docku i případný server v Terminálu. Ověřte, že aktuální providers.js leží vedle server.js, a spusťte Statly znovu.', 'Ukončete Statly přes ikonu u hodin a znovu jej spusťte.'))
