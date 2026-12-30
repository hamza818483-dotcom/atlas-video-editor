from playwright.sync_api import sync_playwright, expect
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from pathlib import Path
import os
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(Path.cwd()/'dist')))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/?tab=Media'
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1500,'height':900})
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(url,wait_until='domcontentloaded'); page.wait_for_function('!!window.ATLAS_EDITOR')
 state=lambda:page.evaluate('ATLAS_EDITOR.getProject().clips')
 undo=page.get_by_role('button',name='Undo',exact=True);redo=page.get_by_role('button',name='Redo',exact=True)
 expect(undo).to_be_disabled(); expect(redo).to_be_disabled()
 speaker=page.locator('[data-clip-id="c1"]');speaker.click(position={'x':15,'y':20});expect(speaker).to_have_attribute('aria-pressed','true');expect(page.locator('.editor-inspector h3',has_text='Speaker main')).to_be_visible();expect(undo).to_be_disabled()
 page.evaluate('ATLAS_EDITOR.seek(4.25)');page.wait_for_function('Math.abs(ATLAS_EDITOR.getState().time - 128/30) < 1e-9')
 page.keyboard.press('s');expect(page.locator('[data-clip-id]')).to_have_count(6);assert abs(state()[0]['duration']-128/30)<.001
 page.keyboard.press('Control+z');expect(page.locator('[data-clip-id]')).to_have_count(5);page.keyboard.press('Control+Shift+z');expect(page.locator('[data-clip-id]')).to_have_count(6);undo.click();expect(page.locator('[data-clip-id]')).to_have_count(5)
 # Move once, then undo in one click despite multiple pointer moves.
 speaker.scroll_into_view_if_needed();box=speaker.bounding_box();x=box['x']+20;y=box['y']+20
 page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+112,y,steps=12);page.mouse.up();page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].start === 2');expect(redo).to_be_disabled();undo.click();page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].start === 0');redo.click();page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].start === 2');undo.click()
 # Trim a short fixture not clipped by viewport.
 page.evaluate('ATLAS_EDITOR.loadProject({clips:[{id:"short",track:"video",title:"Short",start:0,duration:3}]})');expect(page.locator('[data-clip-id]')).to_have_count(1);expect(undo).to_be_disabled();short=page.locator('[data-clip-id="short"]');short.scroll_into_view_if_needed();box=short.bounding_box();x=box['x']+box['width']-4;y=box['y']+20
 page.mouse.move(x,y);page.mouse.down();page.mouse.move(x-56,y,steps=8);page.mouse.up();page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].duration === 2');undo.click();page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].duration === 3')
 # Inspector duplicates, selects and deletes the copy; undo both.
 short.click(position={'x':12,'y':15});page.get_by_role('button',name='Duplicate',exact=True).click();expect(page.locator('[data-clip-id]')).to_have_count(2);assert page.locator('[data-clip-id][aria-pressed="true"]').count()==1
 page.get_by_role('button',name='Delete selected',exact=True).click();expect(page.locator('[data-clip-id]')).to_have_count(1);undo.click();expect(page.locator('[data-clip-id]')).to_have_count(2);undo.click();expect(page.locator('[data-clip-id]')).to_have_count(1)
 # Empty list reload; selection and history clear on project load.
 page.evaluate('ATLAS_EDITOR.loadProject({clips:[]})');expect(page.locator('[data-clip-id]')).to_have_count(0);expect(undo).to_be_disabled();page.wait_for_timeout(450);page.reload(wait_until='domcontentloaded');page.wait_for_function('!!window.ATLAS_EDITOR');expect(page.locator('[data-clip-id]')).to_have_count(0)
 # Multi-select and group across tracks, then move atomically and reload.
 page.evaluate('ATLAS_EDITOR.loadProject({clips:[{id:"gv",track:"video",title:"Grouped video",start:2,duration:3},{id:"ga",track:"audio",title:"Grouped audio",start:1,duration:3}]})')
 expect(page.locator('[data-clip-id]')).to_have_count(2)
 page.get_by_role('button',name='Multi select',exact=True).click()
 page.locator('[data-clip-id="gv"]').click(position={'x':20,'y':18})
 page.locator('[data-clip-id="ga"]').click(position={'x':20,'y':18})
 page.get_by_role('button',name='Group (2)',exact=True).click()
 page.wait_for_function('ATLAS_EDITOR.getTimeline().clips.every(c=>!!c.groupId)')
 page.evaluate('ATLAS_EDITOR.timelineCommand({type:"moveClip",clipId:"gv",toFrame:120,snap:false})')
 page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].start===4 && ATLAS_EDITOR.getProject().clips[1].start===3')
 undo.click();page.wait_for_function('ATLAS_EDITOR.getProject().clips[0].start===2')
 page.get_by_role('button',name='Lock Audio',exact=True).click()
 page.evaluate('ATLAS_EDITOR.timelineCommand({type:"moveClip",clipId:"gv",toFrame:120,snap:false})')
 assert state()[0]['start']==2
 undo.click()
 page.wait_for_timeout(800);page.reload(wait_until='domcontentloaded');page.wait_for_function('!!window.ATLAS_EDITOR')
 assert len({c['groupId'] for c in state()})==1
 page.locator('[data-clip-id="gv"]').click(position={'x':20,'y':18})
 page.get_by_role('button',name='Ungroup',exact=True).click()
 page.wait_for_function('ATLAS_EDITOR.getProject().clips.every(c=>!c.groupId)')
 print('PASS cross-track group move, lock, undo, reload and ungroup')
 page.get_by_role('button',name='Multi select',exact=True).click()
 # The active selection is preselected. Select the other clip.
 page.locator('[data-clip-id="ga"]').click(position={'x':20,'y':18})
 page.get_by_role('button',name='Nest (2)',exact=True).click()
 page.wait_for_function('ATLAS_EDITOR.getTimeline().clips.length===1 && ATLAS_EDITOR.getTimeline().clips[0].compound.children.length===2')
 page.get_by_role('button',name='Unnest',exact=True).click()
 page.wait_for_function('ATLAS_EDITOR.getTimeline().clips.length===2')
 print('PASS compound creation UI and unnest')
 assert not errors,errors
 print('PASS desktop selection, split, undo/redo, drag, trim, duplicate/delete, project reset, empty reload')
 mobile=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=2)
 mobile.goto(url,wait_until='domcontentloaded');mobile.wait_for_function('!!window.ATLAS_EDITOR');mobile.locator('[data-clip-id="c1"]').tap(position={'x':16,'y':18});expect(mobile.locator('[data-clip-id="c1"]')).to_have_attribute('aria-pressed','true');mobile.evaluate('ATLAS_EDITOR.seek(3)');mobile.wait_for_function('ATLAS_EDITOR.getState().time===3');mobile.get_by_role('button',name='Split at playhead').tap();expect(mobile.locator('[data-clip-id]')).to_have_count(6);mobile.get_by_role('button',name='Undo',exact=True).tap();expect(mobile.locator('[data-clip-id]')).to_have_count(5)
 print('PASS mobile tap selection, split, undo')
 browser.close()
server.shutdown()
