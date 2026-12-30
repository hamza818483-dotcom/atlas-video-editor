"""Chromium fake microphone: record, insert at playhead, persist, undo, export."""
from playwright.sync_api import sync_playwright,expect
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from pathlib import Path
from tempfile import TemporaryDirectory
import os,subprocess,array,math
with TemporaryDirectory() as tmp:
    tmp=Path(tmp);source=tmp/'mic.wav'
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','sine=frequency=770:sample_rate=48000:duration=5','-ac','1',str(source)],check=True)
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(Path.cwd()/'dist')))
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',f'--use-file-for-fake-audio-capture={source}','--autoplay-policy=no-user-gesture-required'])
        page=browser.new_page(viewport={'width':1500,'height':900},accept_downloads=True)
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.add_init_script("""(() => {
          const gum=MediaDevices.prototype.getUserMedia;window.micStreams=[];
          MediaDevices.prototype.getUserMedia=async function(...args){const stream=await gum.apply(this,args);micStreams.push(stream);return stream};
        })()""")
        page.goto(f'http://127.0.0.1:{server.server_port}/?tab=Audio');page.wait_for_function('!!window.ATLAS_EDITOR')
        page.evaluate('ATLAS_EDITOR.createProject({name:"Voiceover fixture",clips:[{id:"title",track:"text",title:"Voiceover",text:"Voiceover",start:0,duration:4}]})')
        page.evaluate('ATLAS_EDITOR.seek(1)')
        page.evaluate('ATLAS_EDITOR.setTab("Audio")')
        page.get_by_role('button',name='Record voiceover').click()
        expect(page.get_by_role('button',name='Stop recording')).to_be_visible(timeout=15000)
        page.wait_for_timeout(1250)
        page.get_by_role('button',name='Stop recording').click()
        expect(page.get_by_role('button',name='Insert voiceover')).to_be_visible(timeout=10000)
        page.wait_for_function("micStreams.at(-1).getTracks().every(t=>t.readyState==='ended')")
        page.evaluate('ATLAS_EDITOR.seek(2.5)')
        page.get_by_role('button',name='Insert voiceover').click()
        page.wait_for_function("ATLAS_EDITOR.getProject().clips.some(c=>c.mediaKind==='audio'&&c.start===1&&c.duration>1&&c.mediaKey)")
        page.get_by_role('button',name='Undo',exact=True).click()
        page.wait_for_function('ATLAS_EDITOR.getProject().clips.length===1')
        page.get_by_role('button',name='Redo',exact=True).click()
        page.wait_for_function('ATLAS_EDITOR.getProject().clips.length===2')
        page.wait_for_timeout(1000);page.reload();page.wait_for_function('!!window.ATLAS_EDITOR')
        page.wait_for_function("ATLAS_EDITOR.getProject().clips.some(c=>c.mediaKind==='audio'&&c.start===1)")
        page.evaluate('ATLAS_EDITOR.setTab("Export")')
        page.get_by_label('Format',exact=True).select_option('WebM')
        with page.expect_download(timeout=30000) as dl:
            page.get_by_role('button',name='Export video').click()
        out=tmp/'voice.webm';dl.value.save_as(out)
        def energy(start):
            raw=subprocess.check_output(['ffmpeg','-v','error','-ss',str(start),'-i',str(out),'-t','0.4','-map','0:a','-ar','48000','-ac','1','-f','f32le','-'])
            values=array.array('f',raw);return math.sqrt(sum(x*x for x in values)/len(values))
        assert energy(1.3)>.005 and energy(1.3)>energy(.2)*5
        assert not errors,errors
        print('PASS microphone recording, track release, exact playhead insertion, undo/redo, reload and audible export',flush=True)
        browser.close()
    server.shutdown()
