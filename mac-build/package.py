"""Bundle only the public app, runtime assets and npm dependencies from a clean install."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

base = Path('..')
app = Path('Statly.app')
assert (base / 'node_modules/express/package.json').is_file(), 'Run npm ci first'
assert (app / 'Contents/MacOS/Statly').is_file(), 'Build the launcher first'
resources = ['public/' + file for file in (
    'app.js', 'data.js', 'libsyn.js', 'spotify.js', 'review.js', 'mark.svg', 'style.css',
    'index.html', 'statly-public.txt'
)]
with ZipFile('Statly-macOS.zip', 'w', compression=ZIP_DEFLATED) as z:
    for name in ['Contents/Info.plist', 'Contents/MacOS/Statly', 'Contents/Resources/Statly.icns',
                 'Contents/Resources/launcher.mjs', 'Contents/_CodeSignature/CodeResources']:
        z.write(app / name, 'Statly Public.app/' + name)
    for name in ['package.json', 'package-lock.json', 'server.js', 'providers.js', 'README.md', *resources]:
        z.write(base / name, 'Statly Public Data/' + name)
    for f in sorted((base / 'node_modules').rglob('*')):
        path = f.relative_to(base)
        if f.is_symlink() or not f.is_file() or f.name.startswith('.'):
            continue
        if path.parts[1] in ('lucide', '@fontsource-variable', 'papaparse'):
            if f.name not in ('lucide.min.js', 'papaparse.min.js', 'papaparse.js', 'LICENSE', 'LICENSE.md',
                               'package.json', 'inter-latin-wght-normal.woff2', 'inter-latin-ext-wght-normal.woff2'):
                continue
        elif any(key in path.parts[2:] for key in ('test','tests','example','examples','benchmarks','.github')):
            continue
        elif f.suffix not in ('.js','.json','.cjs','.mjs') and not f.name.lower().startswith(('license','notice','copying')):
            continue
        z.write(f, 'Statly Public Data/' + str(path))
