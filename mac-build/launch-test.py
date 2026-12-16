import os, shutil, tempfile, subprocess, time, urllib.request, json, socket,threading, http.server
from pathlib import Path
src=Path('launcher.mjs').resolve()
with tempfile.TemporaryDirectory(prefix='Statly test – účet ') as out:
    d = Path(out)
    for name in ['package.json','server.js','providers.js']:
        shutil.copy(Path('..')/name,d)
    for name in ['node_modules','public']:
        (d/name).symlink_to((Path('..')/name).resolve())
    opened = d/'open.log'
    op=d/'open'
    op.write_text('#!/bin/sh\necho "$1" >> "'+str(opened)+'"\n')
    op.chmod(0o755)
    launcher=d/'launcher.mjs'
    launcher.write_text(src.read_text().replace('/usr/bin/open',str(op)))
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
    origin='http://localhost:'+str(port)
    (d/'.env').write_text('PORT='+str(port)+'\nGOOGLE_CLIENT_ID=testing\nGOOGLE_CLIENT_SECRET=testing\n')
    def start():
        return subprocess.Popen(['node','--env-file-if-exists=.env',str(launcher)],cwd=d,stdin=subprocess.PIPE)
    def waituntil(fn):
        for i in range(120):
            if fn():return
            time.sleep(.05)
        raise Exception('timeout')
    def pages():
        return opened.read_text().splitlines() if opened.exists() else []
    child=start()
    try:
        waituntil(lambda:len(pages())==1)
        assert pages()==[origin]
        assert 'Statly' in urllib.request.urlopen(origin).read().decode('utf-8')
        assert json.load(urllib.request.urlopen(origin+'/api/status'))['ga']['ready']
        print('Startup, spaces in folder, .env, browser URL, homepage and connection configuration OK')
        child.stdin.write(b'open\n');child.stdin.flush()
        waituntil(lambda:len(pages())==2)
        assert pages()==[origin]*2
        print('Dock reopen OK')
        dup=start()
        try:
            assert dup.wait(timeout=6)==0
            assert pages()==[origin]*3
            assert child.poll()==None
            print('Second launch reuses Statly, leaves original server running OK')
        finally:
            dup.stdin.close()
        child.stdin.close()
        assert child.wait(timeout=4)==0
        print('Quit and cleanup OK')
    finally:
        if child.poll()==None:child.terminate()
    class Other(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b'different app')
        def log_message(self,*args):pass
    with http.server.HTTPServer(('127.0.0.1',port),Other) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        child=start()
        assert child.wait(timeout=7)==12
        assert len(pages())==3
        server.shutdown()
        print('Unrelated app on same port left alone OK')
    (d/'.env').write_text('PORT=abc\n')
    assert start().wait(timeout=4)==14
    print('Invalid settings error OK')
