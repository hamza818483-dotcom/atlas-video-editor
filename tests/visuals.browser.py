"""Visual transforms, effects, timeline media inspection and Bengali subtitles."""
from playwright.sync_api import sync_playwright,expect
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from pathlib import Path
from tempfile import TemporaryDirectory
import os,subprocess
with TemporaryDirectory() as temp:
 tmp=Path(temp); image=tmp/'fixture.png';audio=tmp/'tone.wav'
 subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=red:s=128x128','-frames:v','1','-threads','1',str(image)],check=True)
 subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','sine=f=440:d=2','-c:a','pcm_s16le',str(audio)],check=True)
 srt=tmp/'sample.srt';srt.write_text('1\n00:00:00,500 --> 00:00:01,500\nবাংলা পরীক্ষণ\n',encoding='utf8')
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(Path.cwd()/'dist')))
 Thread(target=server.serve_forever,daemon=True).start()
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
  page=b.new_page(viewport={'width':1500,'height':900},accept_downloads=True)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(f'http://127.0.0.1:{server.server_port}/?tab=Media',wait_until='domcontentloaded');page.wait_for_function('!!window.ATLAS_EDITOR')
  page.evaluate('ATLAS_EDITOR.createProject({clips:[],subtitle:{small:"",hero:""}})')
  upload=page.get_by_label('Upload video, audio or image files');upload.set_input_files(str(image))
  page.wait_for_function('ATLAS_EDITOR.getProject().clips.length===1')
  expect(page.get_by_label('Clip thumbnail')).to_be_visible(timeout=15000)
  pixel='''() => [...document.querySelector('canvas[aria-label="Timeline composition"]').getContext('2d').getImageData(270,200,1,1).data]'''
  page.wait_for_function(f'() => ({pixel})()[0]>200')
  page.get_by_role('button',name='Add keyframe',exact=True).click()
  page.evaluate('ATLAS_EDITOR.seek(2)')
  page.get_by_label('Opacity percent').fill('0')
  page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].keyframes.length===2')
  page.wait_for_function(f'() => ({pixel})()[0]<25')
  page.evaluate('ATLAS_EDITOR.seek(1)')
  page.wait_for_function(f'() => {{let r=({pixel})()[0];return r>75&&r<180}}')
  page.get_by_role('button',name='Reset transform').click()
  page.evaluate('ATLAS_EDITOR.setTab("Effects")')
  page.get_by_role('button',name='Add Warm Grade at 40%').click()
  page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].effects[0].id==="warm-grade"')
  page.wait_for_function(f'() => ({pixel})()[1]>5')
  page.get_by_role('button',name='Remove warm-grade').click()
  page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].effects.length===0')
  page.evaluate('ATLAS_EDITOR.setTab("Transitions");ATLAS_EDITOR.seek(.1)')
  page.get_by_role('button',name='Fade',exact=False).filter(has_text='Fade into').click()
  page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].transitionIn.id==="fade"')
  page.wait_for_function(f'() => ({pixel})()[0]<120')
  page.get_by_role('button',name='Hard Cut',exact=False).filter(has_text='Instant switch').click()
  page.evaluate('ATLAS_EDITOR.setTab("Media");ATLAS_EDITOR.seek(0)')
  upload.set_input_files(str(audio));page.wait_for_function('ATLAS_EDITOR.getProject().clips.length===2')
  expect(page.get_by_label('Audio waveform')).to_be_visible(timeout=15000)
  page.evaluate('ATLAS_EDITOR.setTab("Subtitle")')
  page.get_by_label('Import SRT').set_input_files(str(srt))
  page.wait_for_function('ATLAS_EDITOR.getProject().clips.some(c=>c.text==="বাংলা পরীক্ষণ"&&c.start===.5&&c.duration===1)')
  with page.expect_download() as download:page.get_by_role('button',name='Export SRT').click()
  out=tmp/'out.srt';download.value.save_as(out);assert 'বাংলা পরীক্ষণ' in out.read_text(encoding='utf8')
  page.evaluate('ATLAS_EDITOR.setTab("Export")')
  page.get_by_label('Format',exact=True).select_option('WebM')
  with page.expect_download(timeout=30000) as dl:page.get_by_role('button',name='Export video').click()
  export=tmp/'out.webm';dl.value.save_as(export);assert export.stat().st_size>5000
  assert not errors,errors
  print('PASS source thumbnail, waveform, keyframe interpolation, pixel effect, Bengali SRT import/export and video export')
  b.close()
 server.shutdown()
