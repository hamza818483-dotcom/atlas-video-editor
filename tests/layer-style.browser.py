"""Verify compositing and SDR controls on actual canvas and exported pixels."""
from playwright.sync_api import sync_playwright,expect
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
from tempfile import TemporaryDirectory
from functools import partial
import os,subprocess
with TemporaryDirectory() as folder:
 tmp=Path(folder)
 back=tmp/'blue.png';front=tmp/'key.png'
 subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=blue:s=90x160','-frames:v','1','-threads','1',str(back)],check=True)
 subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=0x00ff00:s=90x160','-vf','drawbox=x=30:y=50:w=30:h=60:color=red:t=fill','-frames:v','1','-threads','1',str(front)],check=True)
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(Path.cwd()/'dist')))
 Thread(target=server.serve_forever,daemon=True).start()
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
  page=b.new_page(viewport={'width':1500,'height':900},accept_downloads=True)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(f'http://127.0.0.1:{server.server_port}/?tab=Media',wait_until='domcontentloaded')
  page.wait_for_function('!!window.ATLAS_EDITOR')
  page.evaluate('ATLAS_EDITOR.createProject({clips:[],subtitle:{small:"",hero:""}})')
  upload=page.get_by_label('Upload video, audio or image files')
  upload.set_input_files(str(back));page.wait_for_function('ATLAS_EDITOR.getTimeline().clips.length===1')
  page.evaluate('ATLAS_EDITOR.seek(0)')
  upload.set_input_files(str(front));page.wait_for_function('ATLAS_EDITOR.getTimeline().clips.length===2')
  pixel='''(x,y)=>[...document.querySelector('canvas[aria-label="Timeline composition"]').getContext('2d').getImageData(x,y,1,1).data]'''
  page.wait_for_function(f'()=>({pixel})(80,100)[1]>200')
  page.get_by_text('Crop and compositing',exact=True).click()
  page.get_by_label('Crop left (%)',exact=True).fill('35')
  page.wait_for_function(f'()=>({pixel})(80,100)[2]>200')
  page.get_by_role('button',name='Undo',exact=True).click()
  page.wait_for_function(f'()=>({pixel})(80,100)[1]>200')
  page.get_by_label('Blend mode',exact=True).select_option('multiply')
  page.wait_for_function(f'()=>Math.max(...({pixel})(270,480).slice(0,3))<25')
  page.get_by_label('Blend mode',exact=True).select_option('source-over')
  page.get_by_label('Mask shape',exact=True).select_option('ellipse')
  page.wait_for_function(f'()=>({pixel})(80,100)[2]>200 && ({pixel})(270,480)[0]>200')
  page.get_by_label('Invert mask',exact=True).check()
  page.wait_for_function(f'()=>({pixel})(270,480)[2]>200')
  page.get_by_label('Mask shape',exact=True).select_option('none')
  page.get_by_text('Chroma key',exact=True).click()
  page.get_by_label('Enable chroma key').check()
  page.wait_for_function(f'()=>({pixel})(80,100)[2]>200 && ({pixel})(270,480)[0]>200')
  page.get_by_text('Colour correction (SDR)',exact=True).click()
  page.get_by_label('Exposure (EV)',exact=True).fill('-1')
  page.wait_for_function(f'()=>({pixel})(270,480)[0]>100 && ({pixel})(270,480)[0]<150')
  page.get_by_role('button',name='Undo',exact=True).click()
  page.wait_for_function(f'()=>({pixel})(270,480)[0]>200')
  page.get_by_role('button',name='Redo',exact=True).click()
  page.wait_for_function(f'()=>({pixel})(270,480)[0]<150')
  page.wait_for_timeout(850);page.reload(wait_until='domcontentloaded')
  page.wait_for_function(f'()=>({pixel})(80,100)[2]>200 && ({pixel})(270,480)[0]>100 && ({pixel})(270,480)[0]<150')
  page.evaluate('ATLAS_EDITOR.setTab("Export")')
  page.get_by_label('Format',exact=True).select_option('WebM')
  with page.expect_download(timeout=45000) as dl:page.get_by_role('button',name='Export video').click()
  out=tmp/'grade.webm';dl.value.save_as(out)
  rgb=subprocess.check_output(['ffmpeg','-v','error','-ss','0.5','-i',str(out),'-frames:v','1','-vf','scale=540:960','-f','rawvideo','-pix_fmt','rgb24','-'])
  outer=rgb[(100*540+80)*3:(100*540+80)*3+3];center=rgb[(480*540+270)*3:(480*540+270)*3+3]
  assert outer[2]>180 and outer[0]<40,outer
  assert 85<center[0]<165 and center[2]<40,center
  assert not errors,errors
  print('PASS crop, blend mode, ellipse and inverted mask, chroma key, real exposure, undo/redo/reload and decoded export pixels')
  b.close()
 server.shutdown()
