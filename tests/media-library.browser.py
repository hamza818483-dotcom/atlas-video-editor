"""Local library persistence and non-destructive media relinking."""
from playwright.sync_api import sync_playwright,expect
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from pathlib import Path
from tempfile import TemporaryDirectory
import os,subprocess
with TemporaryDirectory() as temp:
 tmp=Path(temp);red=tmp/'red.png';blue=tmp/'blue.png'
 for color,path in [('red',red),('blue',blue)]:
  subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i',f'color={color}:s=128x128','-frames:v','1','-threads','1',str(path)],check=True)
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(Path.cwd()/'dist')))
 Thread(target=server.serve_forever,daemon=True).start()
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
  page=browser.new_page(viewport={'width':1500,'height':900})
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(f'http://127.0.0.1:{server.server_port}/?tab=Media',wait_until='domcontentloaded');page.wait_for_function('!!window.ATLAS_EDITOR')
  media=page.get_by_role('region',name='Media panel',exact=True)
  bins=page.get_by_role('region',name='Bins panel',exact=True)
  blue_card=media.locator('article').filter(has=page.get_by_role('button',name='Remove blue.png',exact=True))
  page.evaluate('ATLAS_EDITOR.createProject({clips:[],subtitle:{small:"",hero:""}})')
  page.get_by_label('Upload video, audio or image files').set_input_files([str(red),str(blue)])
  page.wait_for_function('ATLAS_EDITOR.getTimeline().clips.length===1')
  expect(blue_card.get_by_role('img',name='blue.png',exact=True)).to_be_visible();expect(bins.get_by_role('img',name='blue.png',exact=True)).to_be_visible()
  page.wait_for_function('''async()=>{const request=indexedDB.open("atlas-video-editor-timeline",1);const db=await new Promise((ok,fail)=>{request.onsuccess=()=>ok(request.result);request.onerror=fail});const count=await new Promise(ok=>{const r=db.transaction("media").objectStore("media").count();r.onsuccess=()=>ok(r.result)});db.close();return count===2}''')
  page.wait_for_timeout(800);page.reload(wait_until='domcontentloaded');page.wait_for_function('!!window.ATLAS_EDITOR')
  expect(blue_card.get_by_role('img',name='blue.png',exact=True)).to_be_visible();expect(bins.get_by_role('img',name='blue.png',exact=True)).to_be_visible()
  page.evaluate('ATLAS_EDITOR.seek(1.5)')
  page.wait_for_function('ATLAS_EDITOR.getState().time===1.5')
  blue_card.get_by_role('button',name='Add',exact=True).click()
  page.wait_for_function('ATLAS_EDITOR.getTimeline().clips.length===2 && ATLAS_EDITOR.getTimeline().clips[1].start===1.5')
  page.evaluate('ATLAS_EDITOR.loadProject({clips:[{id:"missing",track:"stock",title:"Missing image",mediaKey:"absent-asset",mediaKind:"image",start:0,duration:2}]})')
  page.locator('[data-clip-id="missing"]').click(position={'x':20,'y':18})
  relink=page.get_by_label('Relink media',exact=True);expect(relink).to_be_visible();relink.set_input_files(str(red))
  page.wait_for_function('ATLAS_EDITOR.getTimeline().clips[0].mediaKey!=="absent-asset"')
  pixel='''() => [...document.querySelector('canvas[aria-label="Timeline composition"]').getContext('2d').getImageData(270,200,1,1).data]'''
  page.wait_for_function(f'() => ({pixel})()[0]>180')
  page.get_by_role('button',name='Undo',exact=True).click();page.wait_for_function('ATLAS_EDITOR.getTimeline().clips[0].mediaKey==="absent-asset"')
  expect(relink).to_be_visible()
  page.get_by_role('button',name='Redo',exact=True).click();page.wait_for_function('ATLAS_EDITOR.getTimeline().clips[0].mediaKey!=="absent-asset"')
  page.wait_for_timeout(800);page.reload(wait_until='domcontentloaded');page.wait_for_function('!!window.ATLAS_EDITOR')
  page.wait_for_function(f'() => ({pixel})()[0]>180')
  # Bins relink must update the current preview without reload; same ID.
  page.evaluate('ATLAS_EDITOR.loadProject({clips:[{id:"bins-missing",track:"stock",title:"Missing bins image",mediaKey:"bins-absent",mediaKind:"image",start:0,duration:2}]})')
  page.evaluate('ATLAS_EDITOR.setTab("Media")')
  expect(bins.get_by_text('Missing bins image',exact=True)).to_be_visible()
  with page.expect_file_chooser() as chooser:bins.locator('li').filter(has_text='Missing bins image').get_by_role('button',name='Relink…',exact=True).click()
  chooser.value.set_files(str(blue))
  page.wait_for_function('ATLAS_EDITOR.getTimeline().clips[0].mediaKey==="bins-absent"')
  page.wait_for_function(f'() => ({pixel})()[2]>180')
  page.wait_for_timeout(800);page.reload(wait_until='domcontentloaded');page.wait_for_function('!!window.ATLAS_EDITOR')
  page.wait_for_function(f'() => ({pixel})()[2]>180')
  assert not errors,errors
  print('PASS unused asset recovery, add at playhead, missing media relink, undo/redo, reload and preview')
  browser.close()
 server.shutdown()
