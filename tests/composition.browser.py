"""End-to-end test with generated synthetic media, no third-party assets."""
from playwright.sync_api import sync_playwright,expect
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess,json,os
with TemporaryDirectory() as tmp:
 tmp=Path(tmp); video=tmp/'color.webm'; audio=tmp/'tone.wav'
 subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','color=red:s=160x240:r=30:d=1.5','-f','lavfi','-i','color=blue:s=160x240:r=30:d=1.5','-filter_complex','[0:v][1:v]concat=n=2:v=1:a=0','-c:v','libvpx','-b:v','150k',str(video)],check=True)
 subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','sine=frequency=440:duration=2','-c:a','pcm_s16le',str(audio)],check=True)
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(Path.cwd()/'dist')))
 Thread(target=server.serve_forever,daemon=True).start()
 url=f'http://127.0.0.1:{server.server_port}/?tab=Media'
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
  page=browser.new_page(viewport={'width':1500,'height':900},accept_downloads=True)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(url,wait_until='domcontentloaded');page.wait_for_function('!!window.ATLAS_EDITOR')
  page.evaluate('ATLAS_EDITOR.createProject({name:"Composition fixture",clips:[],subtitle:{small:"",hero:""}})')
  upload=page.get_by_label('Upload video, audio or image files')
  upload.set_input_files(str(video))
  page.wait_for_function('ATLAS_EDITOR.getProject().clips.length===1 && ATLAS_EDITOR.getProject().clips[0].duration>2.9')
  page.evaluate('ATLAS_EDITOR.seek(.4)')
  canvas=page.get_by_label('Timeline composition')
  pixel='''() => {let c=document.querySelector('canvas[aria-label="Timeline composition"]');if(!c)return [];return [...c.getContext('2d').getImageData(270,200,1,1).data]}'''
  page.wait_for_function(f'() => {{const p=({pixel})();return p[0]>180&&p[2]<80}}')
  page.evaluate('ATLAS_EDITOR.seek(1.5)')
  page.wait_for_function('ATLAS_EDITOR.getState().time===1.5')
  page.get_by_role('button',name='Split at playhead').click()
  page.wait_for_function('ATLAS_EDITOR.getProject().clips.length===2 && ATLAS_EDITOR.getProject().clips[1].sourceOffset===1.5')
  page.evaluate('ATLAS_EDITOR.seek(2.2)')
  page.wait_for_function(f'() => {{const p=({pixel})();return p[2]>180&&p[0]<80}}')
  # Imported audio uses its real length and receives its own source.
  page.evaluate('ATLAS_EDITOR.seek(0)')
  upload.set_input_files(str(audio));page.wait_for_function('ATLAS_EDITOR.getProject().clips.length===3')
  page.wait_for_function('ATLAS_EDITOR.getProject().clips[2].mediaKind==="audio"')
  # Persistence across refresh, including actual blob media.
  page.wait_for_timeout(800);page.reload(wait_until='domcontentloaded');page.wait_for_function('!!window.ATLAS_EDITOR')
  page.evaluate('ATLAS_EDITOR.seek(2.2)')
  page.wait_for_function(f'() => {{const p=({pixel})();return p[2]>180&&p[0]<80}}')
  page.evaluate('ATLAS_EDITOR.setTab("Export")')
  page.get_by_label('Format',exact=True).select_option('WebM')
  with page.expect_download(timeout=30000) as download:
   page.get_by_role('button',name='Export video').click()
  out=tmp/'render.webm';download.value.save_as(out)
  probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(out)]))
  assert {v['codec_type'] for v in probe['streams']}=={'video','audio'},probe
  def color_at(t):
   return subprocess.check_output(['ffmpeg','-v','error','-ss',str(t),'-i',str(out),'-frames:v','1','-vf','scale=1:1','-f','rawvideo','-pix_fmt','rgb24','-'])
  first=color_at(.4);last=color_at(2.2)
  assert len(first)==3 and first[0]>first[2]+70,first
  assert len(last)==3 and last[2]>last[0]+70,last
  peak=subprocess.check_output(['ffmpeg','-v','error','-i',str(out),'-map','0:a','-f','s16le','-ac','1','-']).strip()
  assert any(peak), 'No audio signal exported'
  # Hide the video track, keep audio audible, then verify the shared export renderer.
  page.evaluate('ATLAS_EDITOR.seek(1)')
  page.get_by_role('button',name='Hide Video',exact=True).click()
  page.wait_for_function(f'() => {{const p=({pixel})();return p[0]<25&&p[2]<25}}')
  page.get_by_role('button',name='Solo Audio',exact=True).click()
  page.wait_for_function('ATLAS_EDITOR.getTimeline().tracks.find(t=>t.kind==="audio").solo===true')
  with page.expect_download(timeout=30000) as hidden_dl:
   page.get_by_role('button',name='Export video').click()
  hidden=tmp/'hidden.webm';hidden_dl.value.save_as(hidden)
  rgb=subprocess.check_output(['ffmpeg','-v','error','-ss','0.4','-i',str(hidden),'-frames:v','1','-vf','scale=1:1','-f','rawvideo','-pix_fmt','rgb24','-'])
  assert len(rgb)==3 and max(rgb)<30,rgb
  signal=subprocess.check_output(['ffmpeg','-v','error','-i',str(hidden),'-map','0:a','-f','s16le','-ac','1','-'])
  assert any(signal),'Solo audio missing from export'
  page.get_by_role('button',name='Undo',exact=True).click()
  page.get_by_role('button',name='Undo',exact=True).click()
  page.evaluate('ATLAS_EDITOR.seek(.4)')
  page.wait_for_function(f'() => {{const p=({pixel})();return p[0]>180&&p[2]<80}}')
  print('PASS track hide/solo export parity, undo and audible audio')
  # Collapse actual split video and audio into a compound, then reload and export.
  page.evaluate('ATLAS_EDITOR.timelineCommand({type:"nestClips",clipIds:ATLAS_EDITOR.getTimeline().clips.map(c=>c.id),clipId:"nested",title:"Nested A/V"})')
  page.wait_for_function('ATLAS_EDITOR.getTimeline().clips.length===1 && ATLAS_EDITOR.getTimeline().clips[0].compound.children.length===3')
  page.evaluate('ATLAS_EDITOR.seek(2.2)')
  page.wait_for_function(f'() => {{const p=({pixel})();return p[2]>180&&p[0]<80}}')
  page.wait_for_timeout(800);page.reload(wait_until='domcontentloaded');page.wait_for_function('!!window.ATLAS_EDITOR')
  page.evaluate('ATLAS_EDITOR.seek(2.2)')
  page.wait_for_function(f'() => {{const p=({pixel})();return p[2]>180&&p[0]<80}}')
  page.evaluate('ATLAS_EDITOR.setTab("Export")')
  page.get_by_label('Format',exact=True).select_option('WebM')
  with page.expect_download(timeout=30000) as nested_dl:
   page.get_by_role('button',name='Export video').click()
  nested=tmp/'nested.webm';nested_dl.value.save_as(nested)
  nested_rgb=subprocess.check_output(['ffmpeg','-v','error','-ss','2.2','-i',str(nested),'-frames:v','1','-vf','scale=1:1','-f','rawvideo','-pix_fmt','rgb24','-'])
  assert len(nested_rgb)==3 and nested_rgb[2]>nested_rgb[0]+70,nested_rgb
  nested_audio=subprocess.check_output(['ffmpeg','-v','error','-i',str(nested),'-map','0:a','-f','s16le','-ac','1','-'])
  assert any(nested_audio),'Compound omitted audio'
  page.locator('[data-clip-id="nested"]').click(position={'x':20,'y':18})
  page.get_by_role('button',name='Unnest',exact=True).click()
  page.wait_for_function('ATLAS_EDITOR.getTimeline().clips.length===3')
  page.get_by_role('button',name='Undo',exact=True).click()
  page.wait_for_function('ATLAS_EDITOR.getTimeline().clips.length===1')
  print('PASS compound preview, reload, real audio/video export, unnest and undo')
  assert not errors,errors
  print('PASS source-accurate split, real preview, persisted media, audio/video WebM export, decoded red/blue output',flush=True)
  # Mobile image/video preview uses the same renderer.
  mobile=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
  mobile.goto(url,wait_until='domcontentloaded');mobile.wait_for_function('!!window.ATLAS_EDITOR')
  mobile.evaluate('ATLAS_EDITOR.createProject({clips:[]})')
  mobile.get_by_label('Upload video, audio or image files').set_input_files(str(video))
  mobile.wait_for_function('ATLAS_EDITOR.getProject().clips.length===1')
  mobile.evaluate('ATLAS_EDITOR.seek(2.2)')
  mobile.wait_for_function(f'() => {{const p=({pixel})();return p[2]>180&&p[0]<80}}')
  print('PASS mobile media import and source seek',flush=True)
  browser.close()
 server.shutdown()
