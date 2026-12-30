from playwright.sync_api import sync_playwright,expect
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from pathlib import Path
import os
s=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(Path.cwd()/'dist')))
Thread(target=s.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{s.server_port}'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
 for w,h in [(360,800),(390,844),(768,1024),(1024,768),(1280,800),(1500,900)]:
  page=b.new_page(viewport={'width':w,'height':h})
  errs=[];page.on('pageerror',lambda e:errs.append(str(e)))
  page.goto(url+'/?tab=Media',wait_until='domcontentloaded');page.wait_for_function('!!window.ATLAS_EDITOR')
  page.wait_for_timeout(300)
  info=page.evaluate("""() => {const get=s=>{const r=document.querySelector(s).getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,b:r.bottom}}; return {scroll:document.documentElement.scrollWidth,grid:get('.editor-grid'),main:get('.editor-main'),assets:get('.editor-panel'),inspector:get('.editor-inspector'),preview:get('.preview-stage'),timeline:get('.editor-timeline'),nav:get('.bottom-nav'),header:get('.atlas-topbar')}}""")
  print(w,h,info,flush=True)
  assert info['scroll']<=w+2,(w,info)
  assert info['preview']['w']>50 and info['preview']['h']>90,(w,info)
  if w>=1024:
   # Desktop mode intentionally uses full-width preview above a three-panel tools row.
   assert abs(info['main']['w']-info['grid']['w'])<5,(w,info)
   assert abs(info['assets']['x']-info['grid']['x'])<2,(w,info)
   assert abs(info['timeline']['x']-(info['assets']['x']+info['assets']['w']))<2,(w,info)
   assert abs(info['inspector']['x']-(info['timeline']['x']+info['timeline']['w']))<2,(w,info)
   assert abs(info['inspector']['x']+info['inspector']['w']-info['grid']['w'])<2,(w,info)
   assert info['timeline']['w']>=240 and info['timeline']['h']>=180,(w,info)
   assert abs(info['assets']['y']-info['timeline']['y'])<2 and abs(info['inspector']['y']-info['timeline']['y'])<2,(w,info)
   assert info['preview']['b']<=info['timeline']['y']+2 and info['timeline']['b']<=info['nav']['y']+2,(w,info)
  page.get_by_role('button',name='Open sidebar').click();expect(page.get_by_role('dialog',name='Editor menu')).to_be_visible();assert page.locator('.atlas-nav-sections button').count()==32;page.keyboard.press('Escape');expect(page.get_by_role('dialog',name='Editor menu')).to_have_count(0)
  page.locator('.bottom-nav-btn').nth(1).click();expect(page.get_by_role('dialog')).to_be_visible()
  page.keyboard.press('Escape');expect(page.get_by_role('dialog')).to_have_count(0)
  assert not errs,errs
  if w in (390,1500):
   target='desktop' if w==390 else 'mobile'
   page.get_by_role('button',name='Desktop mode ডেস্কটপ মোড' if target=='desktop' else 'Mobile mode মোবাইল মোড').click()
   page.wait_for_function(f'document.documentElement.dataset.viewport==="{target}" && document.querySelector(".atlas-editor").dataset.mode==="{target}"')
   page.wait_for_function(f'document.documentElement.scrollWidth<={w+2}')
   page.reload(wait_until='domcontentloaded');page.wait_for_function(f'document.querySelector(".atlas-editor")?.dataset.mode==="{target}"')
   page.get_by_role('button',name='Mobile mode মোবাইল মোড' if target=='desktop' else 'Desktop mode ডেস্কটপ মোড').click()
   page.wait_for_function('document.documentElement.dataset.viewport!=="'+target+'" && document.querySelector(".atlas-editor").dataset.mode===document.documentElement.dataset.viewport')
   page.get_by_role('button',name='Switch to light theme').click(); assert page.evaluate("!document.documentElement.classList.contains('dark')")
   page.get_by_role('button',name='Switch to dark theme').click(); assert page.evaluate("document.documentElement.classList.contains('dark')")
   page.get_by_role('button',name='Home হোম').click();expect(page.locator('.home-shell')).to_be_visible()
   page.get_by_role('button',name='Open sidebar').click();page.get_by_role('button',name='CutMaster',exact=True).click();expect(page.locator('[aria-label="CutMaster panel"]')).to_be_visible()
  page.close()
 b.close()
s.shutdown()
