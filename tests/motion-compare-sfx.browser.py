"""Exercise real interpolation, compare seeking and synthesized audio against the built editor."""
from playwright.sync_api import sync_playwright, expect
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from pathlib import Path
from tempfile import TemporaryDirectory
import os, subprocess, struct
with TemporaryDirectory() as folder:
 tmp=Path(folder); video=tmp/'source.webm'
 subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=red:s=160x240:r=30:d=4','-c:v','libvpx','-threads','1',str(video)],check=True)
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(Path.cwd()/'dist')))
 Thread(target=server.serve_forever,daemon=True).start()
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
  page=browser.new_page(viewport={'width':1500,'height':900},accept_downloads=True)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(f'http://127.0.0.1:{server.server_port}/?tab=Media',wait_until='domcontentloaded')
  page.wait_for_function('!!window.ATLAS_EDITOR')
  page.evaluate('ATLAS_EDITOR.createProject({clips:[],subtitle:{small:"",hero:""}})')
  page.get_by_label('Upload video, audio or image files').set_input_files(str(video))
  page.wait_for_function('ATLAS_EDITOR.getTimeline().clips.length===1')
  page.evaluate('ATLAS_EDITOR.seek(0)')
  page.get_by_label('Apply motion preset').select_option('punch')
  expect(page.get_by_test_id('transform-graph')).to_be_visible()
  page.wait_for_function('ATLAS_EDITOR.getTimeline().clips[0].keyframes.length===3')
  page.get_by_label('Keyframe interpolation').select_option('hold')
  page.wait_for_function('ATLAS_EDITOR.getTimeline().clips[0].keyframes[0].easing==="hold"')
  page.get_by_role('button',name='Undo',exact=True).click()
  page.wait_for_function('ATLAS_EDITOR.getTimeline().clips[0].keyframes[0].easing==="ease-in-out"')
  page.get_by_role('button',name='Redo',exact=True).click()
  page.wait_for_function('ATLAS_EDITOR.getTimeline().clips[0].keyframes[0].easing==="hold"')
  divider=page.get_by_role('separator',name='Compare divider')
  if not divider.is_visible():page.get_by_role('button',name='Compare · পাশাপাশি').click()
  expect(divider).to_be_visible();divider.focus();divider.press('ArrowRight')
  expect(divider).to_have_attribute('aria-valuenow','55')
  page.evaluate('ATLAS_EDITOR.seek(.2); ATLAS_EDITOR.play()')
  page.wait_for_function('ATLAS_EDITOR.getState().time>.3')
  page.evaluate('ATLAS_EDITOR.seek(2)')
  page.wait_for_function('ATLAS_EDITOR.getState().time>2 && ATLAS_EDITOR.getState().time<3')
  page.evaluate('ATLAS_EDITOR.pause()')
  page.wait_for_function('Math.abs(document.querySelector(".raw-compare-stage video").currentTime-ATLAS_EDITOR.getState().time)<.15')
  page.evaluate('ATLAS_EDITOR.setTab("Sfx");ATLAS_EDITOR.seek(1)')
  page.get_by_role('button',name='Add Whoosh at playhead 0:01.0',exact=False).click()
  page.wait_for_function('ATLAS_EDITOR.getTimeline().clips.some(c=>c.audioRole==="sfx"&&c.start===1&&c.mediaKey)')
  page.wait_for_timeout(850);page.reload(wait_until='domcontentloaded')
  page.wait_for_function('!!window.ATLAS_EDITOR && ATLAS_EDITOR.getTimeline().clips[0].keyframes[0].easing==="hold"')
  expect(page.get_by_role('separator',name='Compare divider')).to_have_attribute('aria-valuenow','55')
  page.evaluate('ATLAS_EDITOR.setTab("Export")')
  page.get_by_label('Format',exact=True).select_option('WebM')
  with page.expect_download(timeout=30000) as download:page.get_by_role('button',name='Export video').click()
  out=tmp/'motion.webm';download.value.save_as(out)
  signal=subprocess.check_output(['ffmpeg','-v','error','-i',str(out),'-map','0:a','-ss','1','-t','0.6','-ac','1','-f','s16le','-'])
  assert signal and max(abs(x[0]) for x in struct.iter_unpack('<h',signal))>100,'Missing synthesized audio'
  assert not errors,errors
  print('PASS motion preset, easing history/reload, compare divider and playback seek, synthesized SFX export after reload')
  browser.close()
 server.shutdown()
