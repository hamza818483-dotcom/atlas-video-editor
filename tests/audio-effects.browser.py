"""End-to-end audio automation and processing: generated stereo test tone."""
from playwright.sync_api import sync_playwright, expect
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from pathlib import Path
from tempfile import TemporaryDirectory
import math, os, subprocess, array

with TemporaryDirectory() as tmp:
    tmp=Path(tmp); tone=tmp/'two-tone.wav'
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','aevalsrc=0.12*sin(2*PI*180*t)+0.12*sin(2*PI*6000*t):s=48000:d=3','-ac','2',str(tone)],check=True)
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(Path.cwd()/'dist')))
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
        page=browser.new_page(viewport={'width':1500,'height':900},accept_downloads=True)
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        # Observe the live destination without substituting any audio processing.
        page.add_init_script("""(() => {
          const connect=AudioNode.prototype.connect; window.atlasAudioProbe=[];
          AudioNode.prototype.connect=function(dest,...rest){
            if(dest instanceof AudioDestinationNode){
              const split=this.context.createChannelSplitter(2);
              const meters=[this.context.createAnalyser(),this.context.createAnalyser()];
              connect.call(this,split);meters.forEach((m,i)=>{m.fftSize=1024;connect.call(split,m,i)});
              window.atlasAudioProbe.push(meters);
            }
            return connect.call(this,dest,...rest);
          }
        })()""")
        url=f'http://127.0.0.1:{server.server_port}/?tab=Media'
        page.goto(url);page.wait_for_function('!!window.ATLAS_EDITOR')
        page.evaluate('ATLAS_EDITOR.createProject({name:"Audio DSP",clips:[]})')
        page.get_by_label('Upload video, audio or image files').set_input_files(str(tone))
        page.wait_for_function('ATLAS_EDITOR.getProject().clips.length===1')
        clip_id=page.evaluate('ATLAS_EDITOR.getProject().clips[0].id')
        page.locator(f'[data-clip-id="{clip_id}"]').click(position={'x':10,'y':12})
        page.evaluate('ATLAS_EDITOR.seek(0)')
        page.get_by_label('Stereo pan',exact=True).fill('-1')
        page.get_by_label('High shelf (5 kHz)',exact=True).fill('-18')
        page.get_by_role('button',name='Add audio key').click()
        page.get_by_label('Audio key interpolation').select_option('hold')
        page.evaluate('ATLAS_EDITOR.seek(1.5)')
        page.get_by_label('Stereo pan',exact=True).fill('1')
        page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].audioStyle.keyframes.length===2')
        page.get_by_role('button',name='Undo',exact=True).click()
        page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].audioStyle.keyframes.length===1')
        page.get_by_role('button',name='Redo',exact=True).click()
        page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].audioStyle.keyframes.length===2')
        page.get_by_label('Enable compressor').check()
        page.get_by_label('Threshold (dB)',exact=True).fill('-10')
        page.get_by_role('button',name='Measure source audio').click()
        expect(page.get_by_text('Source measured (before effects, fades and volume)')).to_be_visible(timeout=10000)
        page.get_by_role('button',name='Set gain toward −1 dBFS source peak').click()
        page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].audioStyle.gainDb>10')
        page.get_by_role('button',name='Undo',exact=True).click()
        page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].audioStyle.gainDb===0')
        page.get_by_label('Enable compressor').uncheck()
        page.wait_for_timeout(900);page.reload();page.wait_for_function('!!window.ATLAS_EDITOR')
        page.wait_for_function('ATLAS_EDITOR.getProject().clips[0]?.audioStyle?.keyframes?.length===2')
        page.locator(f'[data-clip-id="{clip_id}"]').click(position={'x':10,'y':12})
        page.evaluate('ATLAS_EDITOR.seek(0)')
        # A real pointer event has unlocked the AudioContext. Verify post-DSP
        # preview signal is present only in the left channel, then the right.
        page.evaluate('ATLAS_EDITOR.play()')
        rms="""() => {const m=atlasAudioProbe.at(-1); if(!m)return [0,0];return m.map(a=>{const b=new Float32Array(a.fftSize);a.getFloatTimeDomainData(b);return Math.sqrt(b.reduce((s,v)=>s+v*v,0)/b.length)})}"""
        page.wait_for_function(f'() => {{const a=({rms})();return a[0]>.02&&a[0]>a[1]*4}}',timeout=5000)
        page.wait_for_function(f'() => {{const a=({rms})();return a[1]>.02&&a[1]>a[0]*4}}',timeout=7000)
        page.evaluate('ATLAS_EDITOR.pause()')
        page.evaluate('ATLAS_EDITOR.setTab("Export")')
        page.get_by_label('Format',exact=True).select_option('WebM')
        with page.expect_download(timeout=30000) as dl:
            page.get_by_role('button',name='Export video').click()
        out=tmp/'dsp.webm';dl.value.save_as(out)
        def samples(start):
            raw=subprocess.check_output(['ffmpeg','-v','error','-ss',str(start),'-i',str(out),'-t','0.4','-map','0:a','-ar','48000','-ac','2','-f','f32le','-'])
            values=array.array('f',raw);return values[::2],values[1::2]
        def rms_py(a): return math.sqrt(sum(x*x for x in a)/len(a))
        def amplitude(a,f):
            re=sum(x*math.cos(2*math.pi*f*i/48000) for i,x in enumerate(a))
            im=sum(x*math.sin(2*math.pi*f*i/48000) for i,x in enumerate(a))
            return 2*math.hypot(re,im)/len(a)
        left,right=samples(.5);assert rms_py(left)>.02 and rms_py(left)>rms_py(right)*4,(rms_py(left),rms_py(right))
        # High-shelf attenuation appears in decoded export, not just state.
        assert amplitude(left,180)>amplitude(left,6000)*2,(amplitude(left,180),amplitude(left,6000))
        left,right=samples(2);assert rms_py(right)>.02 and rms_py(right)>rms_py(left)*4,(rms_py(left),rms_py(right))
        assert not errors,errors
        print('PASS: audio EQ, source peak measurement, source-key automation, undo/redo, reload, preview stereo and decoded export',flush=True)
        browser.close()
    server.shutdown()
