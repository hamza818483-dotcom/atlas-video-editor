"""Exercise imported LUT, RGB curves, real scopes, effect intensity, transition and decoded export."""
from playwright.sync_api import sync_playwright,expect
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from pathlib import Path
from tempfile import TemporaryDirectory
import os,subprocess
with TemporaryDirectory() as folder:
 tmp=Path(folder);image=tmp/'red.png';lut=tmp/'swap.cube'
 subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=red:s=90x160','-frames:v','1','-threads','1',str(image)],check=True)
 lut.write_text('TITLE "Swap red blue"\nLUT_3D_SIZE 2\n0 0 0\n0 0 1\n0 1 0\n0 1 1\n1 0 0\n1 0 1\n1 1 0\n1 1 1\n')
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(Path.cwd()/'dist')))
 Thread(target=server.serve_forever,daemon=True).start()
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
  page=b.new_page(viewport={'width':1500,'height':900},accept_downloads=True)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(f'http://127.0.0.1:{server.server_port}/?tab=Media',wait_until='domcontentloaded');page.wait_for_function('!!window.ATLAS_EDITOR')
  page.evaluate('ATLAS_EDITOR.createProject({clips:[],subtitle:{small:"",hero:""}})')
  page.get_by_label('Upload video, audio or image files').set_input_files(str(image))
  page.wait_for_function('ATLAS_EDITOR.getTimeline().clips.length===1')
  pixel='''(x,y)=>[...document.querySelector('canvas[aria-label="Timeline composition"]').getContext('2d').getImageData(x,y,1,1).data]'''
  page.wait_for_function(f'()=>({pixel})(270,480)[0]>220')
  page.get_by_text('Colour correction (SDR)',exact=True).click()
  page.get_by_label('Curve output at 100%',exact=True).fill('50')
  page.wait_for_function(f'()=>({pixel})(270,480)[0]>110 && ({pixel})(270,480)[0]<155')
  page.get_by_label('Import 3D LUT',exact=True).set_input_files(str(lut))
  page.wait_for_function(f'()=>({pixel})(270,480)[2]>110 && ({pixel})(270,480)[0]<25')
  page.get_by_text('Colour scopes',exact=True).click();page.get_by_label('Colour scope type').select_option('waveform')
  expect(page.get_by_text('Mean luma',exact=False)).to_be_visible()
  expect(page.get_by_label('waveform display',exact=True)).to_be_visible()
  page.get_by_label('Colour scope type').select_option('vectorscope')
  expect(page.get_by_label('vectorscope display',exact=True)).to_be_visible()
  page.evaluate('ATLAS_EDITOR.setTab("Effects")')
  page.get_by_role('button',name='Add Vignette at 55%',exact=True).click()
  page.wait_for_function('ATLAS_EDITOR.getTimeline().clips[0].effects.some(e=>e.id==="vignette")')
  page.locator('input[type=number][aria-label="vignette intensity"]').fill('100')
  page.wait_for_function(f'()=>({pixel})(10,10)[2]<55 && ({pixel})(270,480)[2]>110')
  page.evaluate('ATLAS_EDITOR.setTab("Transitions"); ATLAS_EDITOR.seek(.1)')
  page.get_by_role('button',name='Apply Wipe transition',exact=True).click()
  page.wait_for_function(f'()=>({pixel})(270,480)[2]<25')
  page.evaluate('ATLAS_EDITOR.seek(1)')
  page.wait_for_function(f'()=>({pixel})(270,480)[2]>110')
  page.get_by_role('button',name='Undo',exact=True).click()
  page.wait_for_function('!ATLAS_EDITOR.getTimeline().clips[0].transitionIn')
  page.get_by_role('button',name='Redo',exact=True).click()
  page.wait_for_function('ATLAS_EDITOR.getTimeline().clips[0].transitionIn.id==="wipe"')
  page.wait_for_timeout(850);page.reload(wait_until='domcontentloaded')
  page.wait_for_function('!!window.ATLAS_EDITOR && ATLAS_EDITOR.getTimeline().clips[0].layerStyle.lut.size===2')
  page.evaluate('ATLAS_EDITOR.seek(1);ATLAS_EDITOR.setTab("Export")')
  page.get_by_label('Resolution',exact=True).select_option('540') if page.get_by_label('Resolution',exact=True).locator('option[value="540"]').count() else None
  page.get_by_label('Format',exact=True).select_option('WebM')
  with page.expect_download(timeout=45000) as dl:page.get_by_role('button',name='Export video').click()
  out=tmp/'advanced.webm';dl.value.save_as(out)
  rgb=subprocess.check_output(['ffmpeg','-v','error','-ss','1.0','-i',str(out),'-frames:v','1','-vf','scale=540:960','-f','rawvideo','-pix_fmt','rgb24','-'])
  mid=rgb[(480*540+270)*3:(480*540+270)*3+3];edge=rgb[(10*540+10)*3:(10*540+10)*3+3]
  assert 90<mid[2]<165 and mid[0]<30,mid
  assert edge[2]<mid[2]-40,edge
  assert not errors,errors
  print('PASS RGB curves, parsed persistent 3D LUT, real scopes, vignette intensity, wipe preview, undo/redo and decoded export')
  b.close()
 server.shutdown()
