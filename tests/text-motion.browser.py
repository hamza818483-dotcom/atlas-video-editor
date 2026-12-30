"""Real text animation and typography in the shared canvas preview and WebM."""
from playwright.sync_api import sync_playwright,expect
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess,os
with TemporaryDirectory() as tmp:
    tmp=Path(tmp)
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(Path.cwd()/'dist')))
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
        page=browser.new_page(viewport={'width':1500,'height':900},accept_downloads=True)
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/?tab=Text');page.wait_for_function('!!window.ATLAS_EDITOR')
        page.evaluate("""ATLAS_EDITOR.createProject({name:'Text motion fixture',clips:[{id:'type',track:'text',title:'Test',text:'ATLAS BANGLA',textSize:150,textFont:'Inter',textPosition:'center',start:0,duration:3}],subtitle:{small:'',hero:''}})""")
        page.locator('[data-clip-id="type"]').click(position={'x':15,'y':12})
        page.get_by_label('Clip text animation',exact=True).select_option('typewriter')
        page.get_by_label('Text animation duration',exact=True).fill('2')
        page.get_by_label('Text font weight').select_option('800')
        page.get_by_label('Stroke width (em)').fill('0.04')
        page.get_by_label('Text stroke colour').fill('#ff0000')
        page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].textStyle.strokeColor==="#ff0000"')
        page.get_by_role('button',name='Undo',exact=True).click()
        page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].textStyle.strokeColor==="#000000"')
        page.get_by_role('button',name='Redo',exact=True).click()
        page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].textStyle.strokeColor==="#ff0000"')
        page.wait_for_timeout(750);page.reload();page.wait_for_function('!!window.ATLAS_EDITOR')
        page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].textMotion.id==="typewriter"')
        # Count white glyph pixels in the rendered frame; no external font fixture required.
        white="""() => {let c=document.querySelector('canvas[aria-label="Timeline composition"]');if(!c)return 0;
          const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;
          for(let i=0;i<d.length;i+=4)if(d[i]>220&&d[i+1]>220&&d[i+2]>220)n++;return n}"""
        page.evaluate("ATLAS_EDITOR.seek(0)")
        page.wait_for_function(f'() => ({white})()===0')
        page.evaluate("ATLAS_EDITOR.seek(.8)")
        page.wait_for_function(f'() => ({white})()>20');middle=page.evaluate(white)
        page.evaluate("ATLAS_EDITOR.seek(2.4)")
        page.wait_for_function(f'() => ({white})()>{middle*1.6}');full=page.evaluate(white)
        assert full>middle*1.6,(full,middle)
        page.evaluate('ATLAS_EDITOR.setTab("Export")')
        page.get_by_label('Format',exact=True).select_option('WebM')
        with page.expect_download(timeout=30000) as dl:
            page.get_by_role('button',name='Export video').click()
        out=tmp/'typewriter.webm';dl.value.save_as(out)
        def white_pixels(t):
            rgb=subprocess.check_output(['ffmpeg','-v','error','-ss',str(t),'-i',str(out),'-frames:v','1','-vf','scale=360:640','-f','rawvideo','-pix_fmt','rgb24','-'])
            return sum(1 for r,g,b in zip(rgb[::3],rgb[1::3],rgb[2::3]) if r>220 and g>220 and b>220)
        early,mid,late=map(white_pixels,[.15,.8,2.3])
        assert late>mid*1.5 and mid>early*1.3,(early,mid,late)
        # Existing animation library applies the actual selected clip, not global subtitle CSS.
        page.locator('[data-clip-id="type"]').click(position={'x':15,'y':12})
        page.evaluate('ATLAS_EDITOR.setTab("TextAnim")')
        page.get_by_role('radio',name='Fade Rise Blur',exact=False).click(timeout=15000)
        page.get_by_role('button',name='Apply Fade Rise Blur',exact=True).click(timeout=15000)
        page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].textMotion.id==="fade-rise-blur"')
        # Every offered preset must change actual timeline canvas pixels over time.
        hash_frame="""() => {const c=document.querySelector('canvas[aria-label="Timeline composition"]');const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let h=2166136261;for(let i=0;i<d.length;i+=4){h=Math.imul(h^d[i],16777619);h=Math.imul(h^d[i+1],16777619);h=Math.imul(h^d[i+2],16777619)}return h>>>0}"""
        choices=page.get_by_label('Clip text animation',exact=True).locator('option').evaluate_all("v=>v.map(e=>e.value).filter(Boolean)")
        assert len(choices)==16
        for animation in choices:
            page.get_by_label('Clip text animation',exact=True).select_option(animation)
            page.get_by_label('Text animation duration',exact=True).fill('1')
            page.evaluate("ATLAS_EDITOR.seek(.13)");page.wait_for_timeout(150)
            first=page.evaluate(hash_frame)
            page.evaluate("ATLAS_EDITOR.seek(.73)")
            page.wait_for_function(f"() => ({hash_frame})()!=={first}",timeout=3000)
        assert not errors,errors
        print('PASS text typography, typewriter preview and decoded export, undo/redo, reload and animation library integration',flush=True)
        browser.close()
    server.shutdown()
