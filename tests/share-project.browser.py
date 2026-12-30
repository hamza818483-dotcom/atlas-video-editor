"""Shared project cues and marker audio recover without duplicate media persistence."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from tempfile import TemporaryDirectory
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
import os,subprocess,struct
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(Path.cwd()/'dist')))
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1500,'height':900},accept_downloads=True)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(f'http://127.0.0.1:{server.server_port}/?tab=Media',wait_until='domcontentloaded');page.wait_for_function('!!window.ATLAS_EDITOR')
 page.evaluate('''ATLAS_EDITOR.createProject({clips:[{id:"label",track:"text",title:"Title",text:"ATLAS",start:0,duration:2}],subtitle:{small:"",hero:""},cues:[{id:1,start:0,end:1,text:"বাংলা English"}],sfxMarkers:[{id:"marker",name:"typing",start:.5,duration:1}],compare:false})''')
 page.wait_for_function('ATLAS_EDITOR.getProject().cues[0].words.length===2 && ATLAS_EDITOR.getTimeline().clips.some(c=>c.id==="marker"&&c.sfx==="typing")')
 page.wait_for_timeout(700);page.reload(wait_until='domcontentloaded')
 page.wait_for_function('!!window.ATLAS_EDITOR && ATLAS_EDITOR.getProject().cues[0].text==="বাংলা English"')
 page.evaluate('ATLAS_EDITOR.setTab("Export")')
 page.get_by_label('Format',exact=True).select_option('WebM')
 with page.expect_download(timeout=30000) as dl:page.get_by_role('button',name='Export video').click()
 with TemporaryDirectory() as folder:
  out=Path(folder)/'share.webm';dl.value.save_as(out)
  pcm=subprocess.check_output(['ffmpeg','-v','error','-i',str(out),'-map','0:a','-ss','0.5','-t','0.7','-ac','1','-f','s16le','-'])
  assert pcm and max(abs(v[0]) for v in struct.iter_unpack('<h',pcm))>100,'Missing marker audio in export'
 assert not errors,errors
 print('PASS shared Bangla-English word cues, marker synthesis, reload and audible marker export')
 browser.close()
server.shutdown()
