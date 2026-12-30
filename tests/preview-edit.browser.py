"""Canvas hit-testing, inline text edit, drag transform, undo and reload."""
from playwright.sync_api import sync_playwright,expect
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from pathlib import Path
import os,subprocess,tempfile
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(Path.cwd()/'dist')))
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1500,'height':900},accept_downloads=True)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(f'http://127.0.0.1:{server.server_port}/?tab=Media',wait_until='domcontentloaded');page.wait_for_function('!!window.ATLAS_EDITOR')
 page.evaluate('ATLAS_EDITOR.createProject({clips:[{id:"title",track:"text",title:"Hello",text:"Hello",textPosition:"center",textSize:100,start:0,duration:4}],subtitle:{small:"",hero:""}})')
 canvas=page.get_by_label('Timeline composition')
 expect(canvas).to_be_visible()
 page.wait_for_timeout(350)
 box=canvas.bounding_box();canvas.click(position={'x':box['width']/2,'y':box['height']/2})
 expect(page.locator('[data-clip-id="title"]')).to_have_attribute('aria-pressed','true')
 expect(page.get_by_test_id('preview-selection')).to_be_visible()
 page.get_by_role('button',name='Edit text',exact=True).click()
 page.get_by_label('Inline clip text').fill('ATLAS edited')
 page.get_by_role('button',name='Apply text',exact=True).click()
 page.wait_for_function('ATLAS_EDITOR.getTimeline().clips[0].text==="ATLAS edited"')
 expect(page.get_by_label('Edit clip text',exact=True)).to_have_value('ATLAS edited')
 mean='''() => {const c=document.querySelector('canvas[aria-label="Timeline composition"]'),a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0,sum=0;for(let i=0;i<a.length;i+=4)if(a[i]>180&&a[i+1]>180&&a[i+2]>180){n++;sum+=(i/4)%c.width}return n?sum/n:-1}'''
 page.wait_for_function(f'() => ({mean})()>0')
 before=page.evaluate(mean)
 handle=page.get_by_role('button',name='Move selected clip',exact=True);expect(handle).to_be_visible()
 handle.scroll_into_view_if_needed()
 handle.click(trial=True)
 b=handle.bounding_box();x=b['x']+b['width']/2;y=b['y']+b['height']/2
 page.evaluate('''() => {window.__gestureTrace=[];for(const type of ['pointerdown','pointermove','pointerup','lostpointercapture'])document.addEventListener(type,e=>window.__gestureTrace.push([type,e.target.getAttribute('aria-label'),e.clientX,e.clientY]),true)}''')
 page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+20,y,steps=8);page.mouse.up()
 print('Gesture trace:',page.evaluate('window.__gestureTrace'),flush=True)
 page.wait_for_function('ATLAS_EDITOR.getTimeline().clips[0].transform.x>0')
 page.wait_for_function(f'() => ({mean})()>{before+10}')
 page.get_by_role('button',name='Undo',exact=True).click()
 page.wait_for_function('!ATLAS_EDITOR.getTimeline().clips[0].transform || ATLAS_EDITOR.getTimeline().clips[0].transform.x===0')
 page.get_by_role('button',name='Redo',exact=True).click()
 page.wait_for_function('ATLAS_EDITOR.getTimeline().clips[0].transform.x>0')
 for name,field in [('Resize selected clip','scale'),('Rotate selected clip','rotation')]:
  handle=page.get_by_role('button',name=name,exact=True);handle.click(trial=True)
  b=handle.bounding_box();x=b['x']+b['width']/2;y=b['y']+b['height']/2
  page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+14,y,steps=5);page.mouse.up()
  page.wait_for_function(f'ATLAS_EDITOR.getTimeline().clips[0].transform.{field}>'+('100' if field=='scale' else '0'))
  page.get_by_role('button',name='Undo',exact=True).click()
  page.wait_for_function(f'ATLAS_EDITOR.getTimeline().clips[0].transform.{field}==='+('100' if field=='scale' else '0'))
 page.wait_for_timeout(800);page.reload(wait_until='domcontentloaded');page.wait_for_function('!!window.ATLAS_EDITOR')
 page.wait_for_function('ATLAS_EDITOR.getTimeline().clips[0].text==="ATLAS edited" && ATLAS_EDITOR.getTimeline().clips[0].transform.x>0')
 page.wait_for_function(f'() => ({mean})()>{before+10}')
 # The exported composition uses the identical text transform.
 page.evaluate('ATLAS_EDITOR.setTab("Export")')
 page.get_by_label('Format',exact=True).select_option('WebM')
 try:
  with page.expect_download(timeout=30000) as download:
   page.get_by_role('button',name='Export video').click()
 except Exception:
  print('Export panel:',page.get_by_role('region',name='Export',exact=True).inner_text(),flush=True)
  print('Page errors:',errors,flush=True)
  raise
 with tempfile.TemporaryDirectory() as folder:
  path=Path(folder)/'title.webm';download.value.save_as(path)
  rgb=subprocess.check_output(['ffmpeg','-v','error','-ss','0.5','-i',str(path),'-frames:v','1','-vf','scale=540:960','-f','rawvideo','-pix_fmt','rgb24','-'])
  xs=[(i//3)%540 for i in range(0,len(rgb),3) if min(rgb[i:i+3])>180]
  assert xs and sum(xs)/len(xs)>before+10,'Text transform missing in export'
 assert not errors,errors
 print('PASS canvas selection sync, inline text edit, drag/pixel transform, undo/redo and reload')
 browser.close()
server.shutdown()
