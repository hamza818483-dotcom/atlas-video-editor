import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SCENE_LAYOUTS, applySceneLayout, autoScenesFromWords, buildBeepWav,
  buildCutPrompt, layoutsForScene, markToSeconds, parseCutJson,
  removeRanges, resolveScenes, splitParts, timeWords,
} from '../src/cutmaster/cutJson.ts';
import {
  getStyle, importStyleJson, listStyles, listUiStyles, registerTemplates, removeCustomStyle, validateStyleConfig,
} from '../src/cutmaster/styleRegistry.ts';

test('splitParts: ~2.3s parts, 1-based, covers duration', () => {
  const parts = splitParts(62.8, [{ start: 0, end: 60 }]);
  assert.ok(parts.length >= 24 && parts.length <= 32, String(parts.length));
  assert.equal(parts[0].index, 1);
  assert.equal(parts[0].start, 0);
  assert.equal(parts[parts.length - 1].end, 62.8);
  for (let i = 1; i < parts.length; i++) assert.equal(parts[i].start, parts[i - 1].end);
});

test('buildBeepWav: RIFF header, beeps make it longer than raw audio', () => {
  const samples = new Float32Array(16000 * 5).fill(0.1);
  const parts = splitParts(5, []);
  const wav = buildBeepWav(samples, parts);
  assert.equal(String.fromCharCode(...wav.slice(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...wav.slice(8, 12)), 'WAVE');
  assert.ok(wav.length > 44 + samples.length * 2, 'beep samples added');
});

test('buildCutPrompt: exact part count + words/remove/scenes structure', () => {
  const prompt = buildCutPrompt({ parts: 34, lang: 'bn' });
  assert.match(prompt, /34 parts/);
  assert.match(prompt, /STEP 1 — words/);
  assert.match(prompt, /STEP 2 — remove/);
  assert.match(prompt, /STEP 3 — scenes/);
  assert.match(prompt, /"words":\[\[0/);
  for (const t of ['full', 'chat', 'counter', 'chart', 'toggle', 'steps', 'network', 'checks', 'crowd', 'compose']) {
    assert.ok(prompt.includes(t), t);
  }
});

const SAMPLE_JSON = JSON.stringify({
  style: 'reel', lang: 'bn', title: 'এটলাসের ২৫টা ফ্রি মডেল টেস্ট',
  words: [
    [0, 'এটলাসে', 1], [1, '২৫টা', 1], [2, 'ফ্রি', 1], [3, 'মডেল', 1], [4, 'টেস্ট', 1], [5, 'আছে', 1],
    [6, 'কেমিস্ট্রি', 2], [7, 'তিনটা', 2], [8, 'বায়োলজি', 2], [9, 'মিক্সড', 2], [10, 'থাকবে', 2], [11, 'সবসময়', 2],
  ],
  remove: [],
  scenes: [
    { type: 'full', at: 0, lines: [{ words: [{ t: '২৫টা', x: true }, { t: 'ফ্রি' }] }, { words: [{ t: 'মডেল', k: true }, { t: 'টেস্ট' }] }] },
    { type: 'counter', at: 'w6', from: 0, to: 3, suffix: 'টা', lines: [{ words: [{ t: 'কেমিস্ট্রি', k: true }] }] },
  ],
});

test('parseCutJson + resolveScenes: words/parts/scenes onto timeline', () => {
  const parsed = parseCutJson('```json\n' + SAMPLE_JSON + '\n```');
  assert.equal(parsed.ok, true);
  assert.equal(parsed.script.words.length, 12);
  assert.equal(parsed.script.scenes.length, 2);
  const parts = [{ index: 1, start: 0, end: 2.3 }, { index: 2, start: 2.3, end: 4.6 }];
  const { scenes, timedWords } = resolveScenes(parsed.script, parts, 4.6, [{ start: 0, end: 4.6 }]);
  assert.equal(scenes[0].start, 0);
  assert.ok(scenes[1].start >= 2.3 && scenes[1].start < 3.2, String(scenes[1].start));
  assert.equal(scenes[1].end, 4.6);
  assert.match(scenes[0].transcript, /২৫টা/);
  assert.equal(scenes[0].lines[0].words[0].x, true);
  assert.equal(timedWords.length, 12);
});

test('markToSeconds: w28, w28e, w28+0.2, 0', () => {
  const timed = timeWords(
    Array.from({ length: 30 }, (_, i) => ({ n: i, word: 'w' + i, part: 1 })),
    [{ index: 1, start: 0, end: 10 }],
    [{ start: 0, end: 10 }],
  );
  assert.equal(markToSeconds(0, timed, 10), 0);
  assert.ok(Math.abs(markToSeconds('w28', timed, 10) - timed[28].start) < 1e-9);
  assert.ok(Math.abs(markToSeconds('w28e', timed, 10) - timed[28].end) < 1e-9);
  assert.ok(Math.abs(markToSeconds('w28+0.2', timed, 10) - (timed[28].start + 0.2)) < 1e-9);
});

test('parseCutJson rejects empty words/scenes honestly', () => {
  assert.equal(parseCutJson('{"words":[],"scenes":[]}').ok, false);
  assert.equal(parseCutJson('no json here').ok, false);
});

test('autoScenesFromWords: 5-14 word scenes, full first, no repeat type', () => {
  const text = 'মাত্র দুই মার্কের জন্য সবাই ভুল করে থাকে। প্রথমে প্রশ্ন পড়ো তারপর অপশন দেখো শেষে উত্তর দাও। এতে ৯০ শতাংশ ভুল কমে যাবে নিশ্চিত।';
  const words = text.split(/\s+/).map((word, i) => ({ n: i, word, start: i * 0.35, end: i * 0.35 + 0.3 }));
  const scenes = autoScenesFromWords(words, words.length * 0.35);
  assert.ok(scenes.length >= 2);
  assert.equal(scenes[0].type, 'full');
  assert.equal(scenes[0].start, 0);
  for (let i = 1; i < scenes.length; i++) {
    if (scenes[i].type !== 'full') assert.notEqual(scenes[i].type, scenes[i - 1].type);
  }
});

test('style card shudhu CutMaster 5ta: Reel Edit FREE + Gold/Lime/Neon/Studio Premium', () => {
  const ui = listUiStyles();
  assert.deepEqual(ui.map((x) => x.name), ['Reel Edit', 'Gold', 'Lime', 'Neon', 'Studio']);
  assert.equal(ui[0].tier, 'free');
  assert.equal(ui[0].layout.ringSize, 59);
  assert.equal(ui[0].id, 'reel-edit', 'default style Reel Edit');
  assert.equal(ui[0].colors.accent, '#C6F01C', 'accent default lime');
  assert.equal(ui[0].gradient.from, '#1F5BFF', 'Reel Edit blue card');
  assert.equal(ui[1].colors.bg, '#2B0A69', 'Gold purple card');
  for (const x of ui.slice(1)) assert.equal(x.tier, 'premium', x.name);
  // extra style pack delete: purono id ele Reel Edit-e fallback
  for (const id of ['atlas-navy-gold', 'doc', 'promo', 'animation', 'motion-graphics', 'auto-gold']) {
    assert.equal(getStyle(id).id, 'reel-edit', id + ' delete');
  }
});

test('style registry is pluggable: partial JSON config becomes a style', () => {
  const cfg = validateStyleConfig({ id: 'My Test Style!', name: 'My Test', colors: { accent: '#06B6D4' } });
  assert.equal(cfg.id, 'my-test-style');
  assert.equal(cfg.colors.accent, '#06B6D4');
  assert.ok(cfg.font.display.includes('Hind Siliguri'), 'missing fields fall back');
  const added = importStyleJson(JSON.stringify({ id: 'unit-test-style', name: 'Unit Test', variant: 'minimal', layout: { videoMode: 'mobile' } }));
  assert.equal(added[0].variant, 'minimal');
  assert.equal(getStyle('unit-test-style').layout.videoMode, 'mobile');
  assert.ok(listStyles().some((s) => s.id === 'unit-test-style'), 'registry-te ache');
  assert.ok(!listUiStyles().some((s) => s.id === 'unit-test-style'), 'kintu UI card-e na — extra card nai');
  assert.throws(() => validateStyleConfig({ name: 'no id' }), /id/);
});

test('Animation 24 layout (23 + Side text), per-scene filter 11-15, duplicate na', async () => {
  assert.equal(SCENE_LAYOUTS.length, 24);
  const { sceneVideoMode, FACE_SAFE_DEFAULT } = await import('../src/cutmaster/sceneDraw.ts');
  const reels = applySceneLayout({ id:'s', index:0, type:'full', start:0, end:3, transcript:'x', lines:[], wordStart:0, wordEnd:1, payload:{type:'full',at:0} }, SCENE_LAYOUTS.find((l) => l.id === 'reels-screen'));
  assert.equal(sceneVideoMode(reels, FACE_SAFE_DEFAULT), 'mobile', 'Reels phone frame, full override na');
  const side = applySceneLayout(reels, SCENE_LAYOUTS.find((l) => l.id === 'side-text'));
  assert.equal(sceneVideoMode(side, FACE_SAFE_DEFAULT), 'square-left', 'Side text screen pashe lekha dane');
  const base = { id: 's1', index: 0, type: 'full', start: 0, end: 3, transcript: 'সবাই ভুল করে থাকে', lines: [], wordStart: 0, wordEnd: 3, payload: { type: 'full', at: 0 } };
  assert.equal(layoutsForScene(base).length, 15);
  const withNum = { ...base, transcript: '৯০ শতাংশ ভুল কমে যাবে' };
  assert.ok(layoutsForScene(withNum).length <= 15);
  assert.ok(layoutsForScene(withNum).some((l) => l.id === 'number'), 'number thakle Number option');
  for (const t of ['full','chat','compose','counter','chart','toggle','steps','network','checks','crowd']) {
    const sc = { ...base, type: t, payload: { type: t, at: 0 } };
    const list = layoutsForScene(sc);
    assert.ok(list.length >= 11 && list.length <= 15, t + ' ' + list.length);
    assert.equal(new Set(list.map((l) => l.id)).size, list.length, t + ' duplicate na');
  }
  const zoom = applySceneLayout(base, SCENE_LAYOUTS.find((l) => l.id === 'zoom-in'));
  assert.equal(zoom.payload.zoom, true);
  assert.equal(zoom.layout, 'full');
  const crowd = applySceneLayout(base, SCENE_LAYOUTS.find((l) => l.id === 'crowd-thins'));
  assert.equal(crowd.type, 'crowd');
  assert.equal(crowd.payload.crowd, 'vanish');
});

test('premium styles are config, no paywall; remove[] ranges', () => {
  for (const id of ['gold', 'lime', 'neon', 'studio']) {
    assert.equal(getStyle(id).id, id, id);
    assert.equal(getStyle(id).tier, 'premium', id);
  }
  const parsed = parseCutJson(SAMPLE_JSON.replace('"remove":[]', '"remove":[["w1","w2"]]'));
  assert.equal(parsed.ok, true);
  const parts = [{ index: 1, start: 0, end: 2.3 }, { index: 2, start: 2.3, end: 4.6 }];
  const { timedWords } = resolveScenes(parsed.script, parts, 4.6, [{ start: 0, end: 4.6 }]);
  const ranges = removeRanges(parsed.script, timedWords, 4.6);
  assert.equal(ranges.length, 1);
  assert.ok(ranges[0].end > ranges[0].start);
});

test('UI flow hubuhu CutMaster: Video -> AI paste -> Edit 7 tab -> MP4, auto-paste nai', async () => {
  const { readFileSync } = await import('node:fs');
  const ui = readFileSync(new URL('../src/cutmaster/CutMasterFlow.tsx', import.meta.url), 'utf8');
  const order = ['Looks right', 'Download audio', 'Copy prompt', "The AI's answer", 'Open in editor', 'Make {exportKind}'];
  let at = -1;
  for (const label of order) {
    const i = ui.indexOf(label, at + 1);
    assert.ok(i > at, label + ' order');
    at = i;
  }
  for (const provider of ['Gemini', 'AI Studio', 'Claude', 'ChatGPT']) assert.ok(ui.includes(provider), provider);
  for (const tab of ['Style', 'Animation', 'Text', 'Picture', 'Colour', 'Sound', 'Pauses']) {
    assert.ok(ui.includes(`'${tab}'`), tab);
  }
  assert.ok(ui.includes("useState<'1080' | '720'>('720')"), 'HD 720 default, Full HD option');
  for (const banned of ['Auto Edit', 'Pipeline JSON', 'Advanced / Pipeline', 'auto-apply',
    'ATLAS Navy Gold']) {
    assert.ok(!ui.includes(banned), 'extra UI thakbe na: ' + banned);
  }
  assert.ok(ui.includes('listUiStyles()'), 'picker-e shudhu CutMaster 5 card');
  assert.ok(ui.includes('cm-steps') && ui.includes('cm-drawer') && ui.includes('cm-style-card'),
    'CutMaster-pray-same design: pill step bar, tab bar, style card');
});

test('ring/box resize: centre fixed, diameter changes, image fixed window', async () => {
  const { ringGeometry, boxGeometry } = await import('../src/cutmaster/sceneDraw.ts');
  const small = ringGeometry(10), mid = ringGeometry(35), big = ringGeometry(60);
  assert.equal(small.cx, mid.cx); assert.equal(mid.cx, big.cx);
  assert.equal(small.cy, mid.cy); assert.equal(mid.cy, big.cy);
  assert.ok(small.d < mid.d && mid.d < big.d);
  assert.ok(Math.abs(ringGeometry(59).d - 552.4) < 1, '59 proportional'); assert.ok(big.ry > big.rx, 'tall oval'); assert.equal(ringGeometry(5).d, ringGeometry(10).d); assert.equal(ringGeometry(99).d, ringGeometry(60).d);
  const b1 = boxGeometry('square-left', 20), b2 = boxGeometry('square-left', 60);
  assert.equal(b1.x, b2.x, 'side screen bam edge fixed, boro hoy dane');
  assert.equal(b1.y + b1.h / 2, b2.y + b2.h / 2);
  assert.ok(b2.w > b1.w);
  const { readFileSync } = await import('node:fs');
  const draw = readFileSync(new URL('../src/cutmaster/sceneDraw.ts', import.meta.url), 'utf8');
  assert.ok(draw.includes('drawVideoFixed'), 'fixed image draw');
  assert.ok(!draw.includes('cy = 90 + d / 2'), 'centre no longer moves with size');
  const ui = readFileSync(new URL('../src/cutmaster/CutMasterFlow.tsx', import.meta.url), 'utf8');
  for (const extra of ['Background override', 'SFX test', 'Voice volume', 'Word pop', 'Timeline-এ silence cut']) {
    assert.ok(!ui.includes(extra), 'extra control delete: ' + extra);
  }
  for (const label of ['Copy prompt', 'Read answer from clipboard', 'Making your video', 'Same style, arranged differently', 'Cut short pauses', 'How loud the effects are', 'Use a cleaned voice', 'fit this scene']) {
    assert.ok(ui.includes(label), label);
  }
});

test('mismatch fixes: parts 2.33s, Message naming, CutMaster JSON schema', async () => {
  assert.equal(splitParts(25.03, []).length, 11);
  assert.equal(splitParts(79.32, []).length, 34);
  const gappy = splitParts(25.03, Array.from({length:20},(_,i)=>({start:i*1.2,end:i*1.2+0.8})));
  assert.equal(gappy.length, 11, 'gap snap count barabe na');
  const { CUT_SCENE_LABEL } = await import('../src/cutmaster/cutJson.ts');
  assert.equal(CUT_SCENE_LABEL.chat, 'Message');
  const cm = JSON.stringify({style:'reel',lang:'bn',title:'t',
    words:[[0,'ক',1],[1,'খ',1],[2,'গ',1],[3,'ঘ',1],[4,'ঙ',1],[5,'চ',1]],
    remove:[],scenes:[
      {type:'chat',at:0,messages:[{t:'তোমাকে দিয়ে হবে না',at:'w0',typing:0.5}]},
      {type:'full',at:'w3',lines:[{t:'একটা জিনিস',k:'b'},{t:'খুব কাছ থেকে',k:'x'}]},
      {type:'checks',at:'w4',rows:[{t:'কেউ ভয়ে শিখে না',ok:false},{t:'কেউ আজই শুরু করে',ok:true}]},
      {type:'chart',at:'w5',dir:'up',lines:[{t:'বাড়ছে'}]},
      {type:'crowd',at:'w5',mode:'wave',wave:'w5',lines:[{t:'সবাই'}]},
    ]});
  const parsed = parseCutJson(cm);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.script.scenes[0].messages[0].text, 'তোমাকে দিয়ে হবে না');
  assert.equal(parsed.script.scenes[1].lines[1].words.at(-1).x, true);
  assert.equal(parsed.script.scenes[2].rows[0].text, 'কেউ ভয়ে শিখে না');
  assert.equal(parsed.script.scenes[3].direction, 'up');
  assert.equal(parsed.script.scenes[4].crowd, 'wave');
  const { readFileSync } = await import('node:fs');
  const ui = readFileSync(new URL('../src/cutmaster/CutMasterFlow.tsx', import.meta.url), 'utf8');
  const ph = ui.match(/placeholder='(\{[^']+\})'/)[1];
  assert.equal(parseCutJson(ph).ok, true, 'placeholder exact valid example');
  assert.ok(ui.includes('setWarnings([])'), 'warning persist na');
  assert.ok(ui.includes('outputDuration') && ui.includes('outputTime'), 'seek label mile');
  assert.ok(ui.includes('no pauses cut — whole video kept'), 'pauses summary mile');
  assert.ok(ui.includes('Add cut hobe na'), 'add cut disabled reason');
  assert.ok(ui.includes('poster'), 'first frame poster');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.ok(app.includes('Day') && app.includes('Night'), 'day/night toggle');
  assert.ok(app.includes('max-w-[1600px]'), 'desktop wide');
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  assert.ok(css.includes('cm-edit-grid') && !css.includes('overflow-x: auto'), 'tab overflow na');
  assert.ok(css.includes('.cm-style-grid { display: grid; grid-template-columns: repeat(4, minmax(0,1fr))'), 'style card ek row 4ta');
  assert.ok(!css.includes('repeat(5, minmax(0,1fr))') && !css.includes('repeat(2, minmax(0,1fr))'), 'style grid onno column na');
});


test('retest mismatch: exact 7 Edit tab, face-safe default, MP4/WebM label', async () => {
  const { readFileSync } = await import('node:fs');
  const ui = readFileSync(new URL('../src/cutmaster/CutMasterFlow.tsx', import.meta.url), 'utf8');
  const tabs = ui.match(/const TABS = \[([^\]]+)\]/)[1]
    .split(',').map((x) => x.trim().replace(/'/g, ''));
  assert.deepEqual(tabs, ['Style', 'Animation', 'Text', 'Picture', 'Colour', 'Sound', 'Pauses']);
  for (const extra of ['Scenes', 'Cuts', 'Background', 'Effects']) {
    assert.ok(!tabs.includes(extra), 'extra tab delete: ' + extra);
  }
  assert.ok(ui.includes('Download {download.kind}'), 'download label dynamic');
  assert.ok(!ui.includes('Download MP4'), 'misleading static MP4 label nai');
  assert.ok(ui.includes('browserExportKind'), 'browser MP4 support check');
  const { FACE_SAFE_DEFAULT, faceSafeFraming, ringGeometry } =
    await import('../src/cutmaster/sceneDraw.ts');
  assert.equal(FACE_SAFE_DEFAULT.ringSize, 33);
  assert.ok(FACE_SAFE_DEFAULT.zoom < 1, 'zoom kom');
  assert.equal(FACE_SAFE_DEFAULT.offsetX, 0);
  assert.equal(FACE_SAFE_DEFAULT.offsetY, 0);
  // Boro face, off-centre — ager 0.22/-0.24 offset clip case
  const f = faceSafeFraming({ cx: 0.72, cy: 0.24, w: 0.55, h: 0.42 }, 720, 1280);
  assert.equal(f.ringSize, 33);
  assert.ok(f.zoom <= 0.84 && f.zoom >= 0.55, String(f.zoom));
  assert.equal(f.offsetX, 0); assert.equal(f.offsetY, 0); // image fixed, ring moves
  assert.ok(f.ringX > 0.5, 'ring face-er dike move');
  // Face box corner ring-er vitore thake kina geometry diye verify
  const { d, cx, cy } = ringGeometry(f.ringSize, f.ringX, f.ringY);
  const dw = 720 * f.zoom, dh = 1280 * f.zoom;
  const faceCx = (720 - dw) / 2 + 0.72 * dw + f.offsetX * 720;
  const faceCy = (1280 - dh) / 2 + 0.24 * dh + f.offsetY * 1280;
  const corner = Math.hypot(faceCx - cx + (0.55 * dw) / 2, faceCy - cy + (0.42 * dh) / 2);
  assert.ok(corner <= d * 0.85, `face corner ${corner} ring-er kachakachi`);
});

test('resolveScenes: JSON part count mismatch rescale, scene sore na', () => {
  const words = Array.from({length:147},(_,i)=>[i,'শব্দ',2+Math.floor(i/4.5)]);
  const scenes = [0,8,16,30,36,45,53,60,67,78,87,92,100,109,115,121,129,138].map((w,i)=>({type:'full',at:i===0?0:'w'+w,lines:[{t:'x'}]}));
  const parsed = parseCutJson(JSON.stringify({style:'reel',lang:'bn',title:'t',words,remove:[],scenes}));
  assert.equal(parsed.ok,true);
  const parts = splitParts(62.8,[]);
  const r = resolveScenes(parsed.script, parts, 62.8, []);
  assert.equal(r.scenes.length,18);
  assert.equal(r.warnings.length,0);
  for(let i=1;i<18;i++) assert.ok(r.scenes[i].start>r.scenes[i-1].start+0.5, `scene ${i+1} start`);
  assert.ok(r.scenes[13].wordEnd-r.scenes[13].wordStart<14,'scene14 words');
});

test('scene strip CutMaster moto: thumb, playhead, holud border, silence lekha, gol play', () => {
  const flow = readFileSync(new URL('../src/cutmaster/CutMasterFlow.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  for (const needle of ['cm-strip', 'cm-playhead', 'cm-thumb-active', 'sceneStripLabel',
    'silent parts were cut', 'Keep the whole video', 'cm-play', 'sec1(outputTime)'])
    assert.ok(flow.includes(needle), needle);
  assert.ok(css.includes('.cm-thumb-active canvas'), 'active holud border');
  assert.ok(css.includes('#f5c542'), 'holud border colour');
  assert.ok(!flow.includes('Silence cut:'), 'purono silence lekha nai');
});

test('transition + sfx CutMaster moto: whoosh/ding/typing, hard cut na', async () => {
  const { sfxSchedule } = await import('../src/cutmaster/sfx.ts');
  const mk=(type,start,end,payload={})=>({id:type+start,type,start,end,payload,lines:[],transcript:'x'});
  const sched=sfxSchedule([mk('full',0,3),mk('counter',3,6),mk('compose',6,9),mk('checks',9,12,{rows:[{text:'a',ok:true},{text:'b',ok:true}]})]);
  assert.ok(sched.some(e=>e.kind==='whoosh'&&e.at===0)); assert.ok(sched.some(e=>e.kind==='riser'&&e.at===3),'counter alada');
  assert.ok(sched.some(e=>e.kind==='ding'));
  assert.ok(sched.filter(e=>e.kind==='type').length>=6);
  assert.ok(sched.some(e=>e.kind==='send'));
  const draw=readFileSync('src/cutmaster/sceneDraw.ts','utf8');
  assert.ok(draw.includes('morphT')&&draw.includes('easeInOutCubic'));
  const flow=readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  assert.ok(flow.includes('sfxSchedule')&&flow.includes('whoosh'));
});

test('AI age model choose, pore Send share-e audio+prompt, direct app fallback', () => {
  const f = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  assert.match(f, /1\. Choose model/);
  assert.match(f, /role="radiogroup"/);
  assert.match(f, /onClick=\{\(\) => setProvider\(pr\)\}/);
  assert.match(f, /Send \$\{provider\.name\}/);
  assert.match(f, /nav\.share/);
  assert.match(f, /nav\.share\(\{ files, text: prompt/);
  assert.match(f, /new File\(\[prompt\], 'prompt\.txt'/);
  assert.match(f, /\[audioFile, promptFile\]/);
  assert.match(f, /gemini\.google\.com\/app\?q=/);
  assert.match(f, /aistudio\.google\.com\/prompts\/new_chat\?prompt=/);
  assert.match(f, /intent:\/\//);
  assert.match(f, /com\.google\.android\.apps\.bard/);
  assert.match(f, /com\.anthropic\.claude/);
  assert.match(f, /com\.openai\.chatgpt/);
  assert.match(f, /window\.location\.href = target/);
  assert.doesNotMatch(f, /window\.open\(url/);
  assert.ok(f.indexOf('1. Choose model') < f.indexOf('2. Send'));
  assert.match(f, /Audio ready hocche/);
  assert.match(f, /setTimeout\(r, 1200\)/);
  assert.doesNotMatch(f, />\s*Download audio\s*</);
  assert.doesNotMatch(f, />\s*Copy prompt\s*</);
});

test('Header hamburger sidebar drawer, button pill agger moto', () => {
  const f = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  assert.match(f, /cm-drawer/); assert.match(f, /cm-side-panel/); assert.match(f, /cm-tab/);
  assert.doesNotMatch(f, /cm-side-item/);
  assert.match(readFileSync('src/App.tsx','utf8'), /cm-hamburger/);
  assert.match(readFileSync('src/index.css','utf8'), /translateX\(-105%\)/);
});

test('Smooth easing + word reveal + checks tick choto centre', async () => {
  const { easeOutQuint, easeInOutCubic, easeOutBackSoft, wordRevealStart, videoRect } =
    await import('../src/cutmaster/sceneDraw.ts');
  assert.equal(easeOutQuint(0), 0); assert.equal(easeOutQuint(1), 1);
  assert.ok(easeOutQuint(0.5) > 0.9, 'quint soft landing');
  assert.equal(easeInOutCubic(0.5), 0.5);
  assert.ok(easeOutBackSoft(0.8) > 1 && easeOutBackSoft(0.8) < 1.05, 'gentle pop');
  assert.equal(wordRevealStart(2, 1.5, 3), 1.5);
  assert.ok(Math.abs(wordRevealStart(2, null, 3) - 0.18) < 1e-9);
  assert.equal(wordRevealStart(9, 9, 3), 2.6);
  const fr = { mode:'ring', ringSize:59, zoom:1, offsetX:0, offsetY:0 };
  assert.equal(videoRect('full', null, fr).w, 720);
  assert.equal(videoRect('ring', { type:'checks' }, fr).w, 400);
  const draw = readFileSync('src/cutmaster/sceneDraw.ts','utf8');
  assert.ok(draw.includes('const ccx = area.x + 58'));
  assert.ok(draw.includes('cr = 27'));
  assert.ok(!draw.includes('ctx.arc(area.x + 52, y + cardH / 2, 31'));
  const reg = readFileSync('src/cutmaster/styleRegistry.ts','utf8');
  assert.ok(reg.includes('Baloo Da 2') && reg.includes('#FFDC7A') && reg.includes('#1F5BFF'));
});

test('Desktop mode: preview majhkhane full-height, zoom-out, side-e na', () => {
  const css = readFileSync('src/index.css','utf8');
  const flow = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  const app = readFileSync('src/App.tsx','utf8');
  assert.match(flow, /cm-preview-wrap/); assert.match(flow, /cm-preview-canvas/);
  assert.doesNotMatch(flow, /max-w-\[330px\]/);
  assert.match(css, /@media \(min-width: 768px\)/);
  assert.match(css, /\.cm-preview-wrap \{ position: relative; width: min\(100%, 620px\)/);
  assert.doesNotMatch(css, /grid-template-columns: minmax\(340px, 46%\)/);
  assert.match(css, /margin-inline: auto/);
  assert.match(css, /overflow-x: clip/);
  assert.doesNotMatch(app, /lg:max-w-none/);
});

test('Zoom lock: desktop mode-eo zoom in hobe na (LMS moto)', () => {
  const html = readFileSync('index.html','utf8');
  assert.match(html, /maximum-scale=1/);
  assert.match(html, /minimum-scale=1/);
  assert.match(html, /user-scalable=no/);
  const css = readFileSync('src/index.css','utf8');
  assert.match(css, /touch-action: pan-x pan-y/);
  const main = readFileSync('src/main.tsx','utf8');
  assert.match(main, /touches\.length>1/);
});

test('exact marking crop + screen change type onujayi sfx', async () => {
  const { markingCrop, ringGeometry, guideTransform } = await import('../src/cutmaster/sceneDraw.ts');
  const f = { mode:'ring', ringSize:40, zoom:1, offsetX:0, offsetY:0, ringX:0.5, ringY:0.3 };
  const c = markingCrop(f, 720, 1280);
  const g = ringGeometry(40, 0.5, 0.3); const { sc } = guideTransform(720,1280);
  assert.ok(Math.abs(c.cw - g.rx*2/sc) < 0.01); assert.ok(Math.abs(c.ch - g.ry*2/sc) < 0.01);
  assert.ok(Math.abs(c.cx - g.cx) < 0.01); assert.ok(Math.abs(c.cy - g.cy) < 0.01);
  const { sfxSchedule } = await import('../src/cutmaster/sfx.ts');
  const mk=(type,start,end)=>({id:type+start,type,start,end,lines:[],payload:{},transcript:''});
  const whoosh = sfxSchedule([mk('full',0,3),mk('chat',3,6),mk('counter',6,9)]).filter(e=>e.kind==='whoosh');
  assert.equal(whoosh.length, 1, 'shudhu full-e whoosh, baki alada');
});

test('prompt 100% CutMaster structure + double kotha na', async () => {
  const { buildCutPrompt } = await import('../src/cutmaster/cutJson.ts');
  const p = buildCutPrompt({ parts: 34 });
  for (const n of ['split into 34 parts separated by beeps','STEP 1 — words','[number,"word",part]','Part is 1..34','Bangla in Bangla script','STEP 2 — remove','[["w40","w47"]]','STEP 3 — scenes','about 20 scenes, 5–14 words','"w28e"','first scene is at:0','full:','chat:','counter:','chart:','toggle:','steps:','network:','checks:','crowd:','compose:','full is the DEFAULT: at least half','Open and close with full','at least one full scene between non-full','same non-full type twice','KEY words, not subtitles','no added claim, number, name or brand','Output ONLY valid JSON','"style":"reel"']) assert.ok(p.includes(n), n);
  const fs = await import('node:fs');
  const draw = fs.readFileSync(new URL('../src/cutmaster/sceneDraw.ts', import.meta.url), 'utf8');
  assert.ok(draw.includes('lineWords.has(s.words[idx].word)'));
});

test('double lekha na: Normal-e subtitle off, Class Shorts-e niche box on', async () => {
  const fs = await import('node:fs');
  const flow = fs.readFileSync(new URL('../src/cutmaster/CutMasterFlow.tsx', import.meta.url), 'utf8');
  assert.ok(flow.includes("const showSubtitle = isClassShorts || templateId === 'guidelines';"));
});

test('Template 2 Class Shorts: topic box upore, kotha box niche, class prompt', async () => {
  const { EDIT_TEMPLATES, TEMPLATE_CONFIGS } = await import('../src/cutmaster/templates/index.ts');
  assert.deepEqual(EDIT_TEMPLATES[1], { serial: 2, id: 'class-shorts', name: 'Class Shorts' });
  const cfg = TEMPLATE_CONFIGS.find((c) => c.id === 'class-shorts');
  assert.equal(cfg.subtitleOn, true); assert.equal(cfg.topicBox, true);
  assert.equal(cfg.promptVariant, 'class');
  assert.equal(cfg.subtitle.currentColor, '#FFD400');
  assert.match(cfg.font.subtitle, /Hind Siliguri/);
  assert.equal(cfg.sound.musicVol, 50);
  const st = registerTemplates([cfg])[0];
  assert.equal(st.subtitleOn, true); assert.equal(st.topicBox, true);
  const { buildCutPrompt, parseCutJson } = await import('../src/cutmaster/cutJson.ts');
  const cp = buildCutPrompt({ parts: 10, templateId: 'class-shorts' });
  assert.match(cp, /CLASS SHORTS/); assert.match(cp, /"topic"/);
  assert.doesNotMatch(buildCutPrompt({ parts: 10 }), /CLASS SHORTS/);
  const parsed = parseCutJson(JSON.stringify({ style:'reel', lang:'bn', title:'T', topic:'কোষ বিভাজন',
    words:[[0,'কোষ',1],[1,'বিভাজন',1]], remove:[],
    scenes:[{type:'full',at:0,lines:[{t:'কোষ বিভাজন',k:'x'}]}] }));
  assert.equal(parsed.ok, true); assert.equal(parsed.script.topic, 'কোষ বিভাজন');
  const d = readFileSync('src/cutmaster/sceneDraw.ts','utf8');
  assert.match(d, /drawClassBanner/);
  assert.match(d, /solid banner, niche solid/);
  assert.match(d, /current word yellow/);
  const flow = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  assert.match(flow, /Topic name for the top box/);
  assert.match(flow, /promptVariant: templateId === 'class-shorts'/);
});

test('video screen-e angul rekhe scroll: pan-y, drag scroll block na', () => {
  const flow = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  assert.doesNotMatch(flow, /cm-preview-canvas touch-none/);
  assert.match(flow, /scroll wins/);
  assert.match(flow, /pointercancel/);
  assert.match(readFileSync('src/index.css','utf8'), /\.cm-preview-canvas \{[^}]*touch-action: pan-y/);
});

test('Video niche button panel agger moto + sidebar extra', () => {
  const f = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  assert.match(f, /cm-below-controls/);
  assert.match(f, /editControls\('below'\)/);
  assert.match(f, /editControls\('drawer'\)/);
  assert.match(f, /cm-drawer/);
  // niche panel sceneStrip-er pore, drawer-er age
  assert.ok(f.indexOf('cm-below-controls') > f.indexOf('{sceneStrip}'));
  for (const label of ['Home', 'My videos', 'How to use', 'Support']) assert.ok(f.includes(label), label);
  assert.match(readFileSync('src/index.css','utf8'), /\.cm-below-controls/);
});

test('Tab feature audit: music 50 default + element panel Let go/Take whole box', () => {
  const reg = readFileSync('src/cutmaster/styleRegistry.ts','utf8');
  assert.ok(!reg.includes('musicVol: 20')); assert.match(reg, /musicVol: 50/);
  const f = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  for (const label of ['Let go','Take whole box','Element panel','onDoubleClick']) assert.ok(f.includes(label), label);
  assert.match(readFileSync('src/cutmaster/sceneDraw.ts','utf8'), /if \(o\.hidden\) continue/);
});

test('Auto scroll off: strip nijer bhitore, page scroll na', () => {
  const f = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  assert.equal((f.match(/scrollIntoView/g) || []).length, 4, 'Edit/template/My videos/Try sample click-e, playback auto na');
  assert.match(f, /box\.scrollTo\(\{ left:/);
});

test('Screen change crossfade + icon glyph + lekha overlap na', () => {
  const d = readFileSync('src/cutmaster/sceneDraw.ts','utf8');
  assert.match(d, /drawNodeIcon\(ctx, icon, pts\[i\]\.x/);
  for (const icon of ['facebook','youtube','whatsapp','heart','search','gear','globe']) assert.ok(d.includes(`case '${icon}'`), icon);
  assert.match(d, /ctx\.globalAlpha = 1 - morphT; drawCrop\(prevMode\)/);
  assert.ok(d.includes('1 - morphT2 / 0.7'));
  assert.match(d, /lineHeights/); assert.match(d, /Array\.from\(full\)/);
  assert.ok(!d.includes('labelLines[0] || label'));
});

test('Premium polish skill: depth glow vignette card shadow stagger', () => {
  const d = readFileSync('src/cutmaster/sceneDraw.ts','utf8');
  for (const k of ['ambient accent glow','vignette','shadowBlur = 18','shadowBlur = 22','strokeText','1 - morphT2 / 0.7']) assert.ok(d.includes(k), k);
});

test('Network label pill + face kata na + refresh time + text click edit', () => {
  const d = readFileSync('src/cutmaster/sceneDraw.ts','utf8');
  assert.match(d, /count === 2/); assert.match(d, /Label pill radial baire/);
  assert.match(d, /crop expand \(marking pura vitore, face kata na/);
  const f = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  for (const k of ['restoreTimeRef','pagehide','setInterval(saveNow, 1000)','cm-inline-edit','setTextEditId(activeScene.id)']) assert.ok(f.includes(k), k);
});

test('Picture/logo size position slider preset drag select', () => {
  const f = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  for (const k of ['Picture left right position','Picture up down position','Element left right position','Top right','Bottom left','setElementId(id)']) assert.ok(f.includes(k), k);
});


test('Template system ready: config add dile card auto, remove korle gayeb', async () => {
  const { TEMPLATE_CONFIGS } = await import('../src/cutmaster/templates/index.ts');
  assert.ok(Array.isArray(TEMPLATE_CONFIGS));
  registerTemplates([{ id: 'future-template', name: 'Future', colors: { accent: '#06B6D4' } }]);
  assert.ok(listUiStyles().some((x) => x.id === 'future-template'), 'template card auto');
  assert.equal(getStyle('future-template').colors.accent, '#06B6D4');
  removeCustomStyle('future-template');
  assert.ok(!listUiStyles().some((x) => x.id === 'future-template'));
});

test('Premium font hero gradient glossy soft shadow', () => {
  const d = readFileSync('src/cutmaster/sceneDraw.ts','utf8');
  assert.match(d, /Premium font \(GPT glossy idea/);
  assert.match(d, /createLinearGradient\(0, y - size/);
});

test('Inline typing screen-ei + picture drag resize handle', () => {
  const f = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  for (const k of ['cm-inline-edit','Edit text on screen','cm-el-box','cm-el-handle']) assert.ok(f.includes(k), k);
  assert.ok(!f.includes('Text on screen — click kore edit'), 'niche box na');
  const css = readFileSync('src/index.css','utf8');
  assert.match(css, /\.cm-inline-edit\{ position:absolute/);
  assert.match(css, /\.cm-el-handle/);
});


test('Text paltale font animation style thake k x preserve', () => {
  const f = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  assert.match(f, /old \? \{ t, k: old\.k, x: old\.x \}/);
  assert.match(f, /textToLines\(e\.target\.value, hero, sc\.lines\)/);
});

test('SFX type onujayi alada, sob whoosh na', async () => {
  const { sfxForScene } = await import('../src/cutmaster/sfx.ts');
  const mk = (type, payload={}) => ({ id:type, index:0, type, start:0, end:3, transcript:'x y z', lines:[], payload });
  const kinds = {};
  for (const t of ['full','chat','counter','chart','toggle','steps','checks','network','crowd','compose'])
    kinds[t] = [...new Set(sfxForScene(mk(t,{messages:[1,2],rows:[{ok:true}],nodes:[1,2,3]}),false).map(e=>e.kind))];
  assert.deepEqual(kinds.chat,['sweep','bubble']); assert.deepEqual(kinds.network,['sweep','chime']); // sweep = card wipe
  assert.deepEqual(kinds.crowd,['sweep','cheer']); assert.ok(kinds.compose.includes('type')&&kinds.compose.includes('send'));
  assert.ok(!kinds.chat.includes('whoosh')&&!kinds.network.includes('whoosh'));
  const steps=sfxForScene(mk('steps',{count:3}),false).filter(e=>e.kind==='tick'); assert.ok(steps[2].pitch>steps[0].pitch,'pitch bare');
});

test('full beshi box kom: auto scene overlay, manual ring thake', async () => {
  const { sceneVideoMode, fullCoverOffset } = await import('../src/cutmaster/sceneDraw.ts');
  const fr = { mode:'ring', ringSize:40, zoom:1, offsetX:0, offsetY:0, ringX:0.5, ringY:0.3 };
  assert.equal(sceneVideoMode({ type:'chat' }, fr), 'full');
  assert.equal(sceneVideoMode({ type:'chat', layout:'ring' }, fr), 'ring');
  assert.equal(sceneVideoMode({ type:'full', layout:'full' }, fr), 'full');
  const o = fullCoverOffset(fr, 720, 1280);
  assert.ok(o.dx <= 0 && o.dy <= 0);
  const flow = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  assert.match(flow, /assignModerateLayouts/); assert.doesNotMatch(flow, /i % 5 === 4/);
});

test('logo home + New/Saved JSON + segment card + pinch slider nai', () => {
  const app = readFileSync('src/App.tsx','utf8');
  const flow = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  const css = readFileSync('src/index.css','utf8');
  assert.match(app, /atlas-editor-home/);
  assert.match(app, /ATLAS Video Editor home/);
  assert.match(flow, /New video/); assert.match(flow, /Saved/);
  assert.match(flow, /JSON saved/); assert.match(flow, /openSavedProject/);
  assert.match(flow, /cm-segment/); assert.match(css, /\.cm-segment/);
  assert.match(flow, /aria-label="Ring size"/, 'Ring size slider ache (CutMaster moto)');
  assert.match(flow, /pinchRef/); assert.match(flow, /pointersRef/);
  assert.match(flow, /touchAction: 'pan-y'/, 'canvas scroll block na, frame handle alada');
});

test('cache cap 80MB, duplicate copy na, boro video JSON-only', () => {
  const persist = readFileSync('src/cutmaster/persist.ts','utf8');
  const flow = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  assert.match(persist, /MAX_SAVED_BYTES = 80 \* 1024 \* 1024/);
  assert.match(persist, /needsVideo/);
  assert.match(persist, /clearLegacyProjectFile/);
  assert.doesNotMatch(flow, /saveProjectFile\(f\)/);
  assert.match(flow, /Edit a video/);
});

test('overlay mukher upore na, buk niche max ordhek cover', async () => {
  const { sceneArea } = await import('../src/cutmaster/sceneDraw.ts');
  const a = sceneArea('full', 40);
  assert.ok(a.y >= 1280 * 0.55, 'buk level niche');
  assert.ok(a.h <= 1280 * 0.5, 'max 2/4 cover');
  assert.ok(a.y + a.h <= 1280);
});

test('tick animation + word order timing monotonic', async () => {
  const { monotonicReveal } = await import('../src/cutmaster/sceneDraw.ts');
  assert.deepEqual(monotonicReveal([0.5, 0.1, 0.9, 0.2]), [0.5, 0.5, 0.9, 0.9]);
  const draw = readFileSync('src/cutmaster/sceneDraw.ts','utf8');
  assert.match(draw, /Tick draw animation/);
  assert.match(draw, /revealStarts/);
});

test('kalo box choto content onujayi + frame onujayi choto-boro + platform icon', async () => {
  const { overlayArea, videoRect, platformIcon } = await import('../src/cutmaster/sceneDraw.ts');
  const mk = (type, payload={}, lines=[{words:[{t:'x'}]}]) => ({ id:type, index:0, type, start:0, end:3, transcript:'x', lines, payload });
  const chat1 = overlayArea(mk('chat',{messages:[{text:'hi'}]}));
  const checks3 = overlayArea(mk('checks',{rows:[{ok:true},{ok:true},{ok:true}]}));
  assert.ok(chat1.h < 260, 'ek message-e box choto, lomba na');
  assert.ok(checks3.h > chat1.h, 'content barle box bare');
  assert.ok(chat1.w <= 608 && chat1.y >= 1280*0.55, 'pashe choto, mukher upore na');
  assert.ok(chat1.y + chat1.h <= 1280*0.95);
  const fr = (ringSize, frameShape) => ({ mode:'ring', ringSize, zoom:1, offsetX:0, offsetY:0, frameShape });
  assert.equal(videoRect('ring', mk('checks'), fr(59)).w, 400);
  assert.ok(videoRect('ring', mk('checks'), fr(30)).w >= 372, 'main screen floor, beshi choto na');
  assert.ok(videoRect('ring', mk('checks'), fr(60)).w > videoRect('ring', mk('checks'), fr(30)).w);
  assert.ok(videoRect('ring', mk('network'), fr(30)).w < videoRect('ring', mk('network'), fr(59)).w, 'circular-o choto-boro');
  assert.equal(platformIcon('Facebook'), 'facebook');
  assert.equal(platformIcon('ইউটিউব'), 'youtube');
  assert.equal(platformIcon('Telegram'), 'telegram');
  assert.equal(platformIcon('model'), null);
});

test('word icon/SFX unnati graph poriborton + mobile majhe + kotha upore', async () => {
  const { wordIcon, videoRect, boxGeometry } = await import('../src/cutmaster/sceneDraw.ts');
  const { sfxForScene } = await import('../src/cutmaster/sfx.ts');
  assert.equal(wordIcon('উন্নতি'), 'up');
  assert.equal(wordIcon('পরিবর্তন'), 'swap');
  assert.equal(wordIcon('ফ্রি'), 'gift');
  const mk = (words) => ({ id:'x', index:0, type:'full', start:0, end:3, transcript:words.join(' '),
    lines:[{words:words.map(t=>({t}))}], payload:{} });
  assert.ok(sfxForScene(mk(['উন্নতি','হবে']), false).some(e=>e.kind==='riser'));
  const pori = sfxForScene(mk(['পরিবর্তন','আসবে']), false);
  assert.ok(pori.some(e=>e.kind==='whoosh') && pori.some(e=>e.kind==='click'));
  const fr = { mode:'ring', ringSize:59, zoom:1, offsetX:0, offsetY:0 };
  const mob = boxGeometry('mobile', 59);
  assert.ok(mob.w >= 392 && mob.h >= 690, 'Reels phone frame boro');
  const topScene = { type:'steps', payload:{ position:'top' } };
  const rTop = videoRect('ring', topScene, fr);
  const rNorm = videoRect('ring', { type:'steps', payload:{} }, fr);
  assert.ok(rTop.y > 300 && rTop.w < rNorm.w, 'screen kothar niche, balanced');
  const flow = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  assert.match(flow, /ek screen ek style/);
  assert.doesNotMatch(flow, /scene\?\.accent/);
});

test('skill system template-er jonno ready', async () => {
  const { TEMPLATE_SKILLS, skillById } = await import('../src/cutmaster/templates/index.ts');
  assert.ok(TEMPLATE_SKILLS.length >= 8);
  assert.equal(skillById('sfx').name, 'Sound design');
  assert.ok(skillById('word-icon'));
});

test('screen choto hole khali jaygay lekha boro font', () => {
  const d = readFileSync('src/cutmaster/sceneDraw.ts','utf8');
  assert.match(d, /khali jaygay lekha/);
  assert.match(d, /sceneArea\(mode, ringSize, scene\)/);
  assert.match(d, /videoBottom \+ 28/);
  assert.match(d, /1\.65\)/);
});

test('home template serial nam Normal, colour style vitore, frame list compact, niche help', async () => {
  const { EDIT_TEMPLATES } = await import('../src/cutmaster/templates/index.ts');
  assert.deepEqual(EDIT_TEMPLATES[0], { serial: 1, id: 'normal', name: 'Normal' });
  const flow = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  assert.match(flow, /id="cm-template"/);
  assert.match(flow, /Template \{t\.serial\}/);
  assert.doesNotMatch(flow, /id="cm-style"/);
  assert.match(flow, /tab === 'Style'.*stylePicker\(true\)/s, 'colour style editor vitore');
  assert.match(flow, /THUMB_W = 56, THUMB_GAP = 6/);
  const app = readFileSync('src/App.tsx','utf8');
  assert.match(app, /Help/); assert.match(app, /Privacy/); assert.match(app, /Terms/);
});

test('frame box smooth: live ref drag, float pinch, smootherstep morph, thumb cache', async () => {
  const { easeInOutSmoother, MORPH_SEC } = await import('../src/cutmaster/sceneDraw.ts');
  assert.equal(easeInOutSmoother(0), 0); assert.equal(easeInOutSmoother(1), 1);
  assert.equal(easeInOutSmoother(0.5), 0.5);
  assert.ok(easeInOutSmoother(0.1) < 0.02, 'shurute velocity kom, jhatka na');
  assert.ok(MORPH_SEC >= 0.5);
  const flow = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  assert.match(flow, /framingLiveRef/, 'drag live ref-e, state re-render na');
  assert.match(flow, /grabDX/, 'grab offset, box laf dey na');
  assert.match(flow, /getCoalescedEvents/, 'fresh pointer point, lag kom');
  assert.doesNotMatch(flow, /Math\.round\(pinchRef/, 'pinch integer step na');
  assert.match(flow, /data-thumb/, 'thumb effect-e redraw, proti render-e na');
  assert.doesNotMatch(flow, /ref=\{\(cv\) => drawThumb/, 'inline thumb ref nai');
  const d = readFileSync('src/cutmaster/sceneDraw.ts','utf8');
  assert.match(d, /backgroundCanvas/, 'bg cache, proti frame gradient na');
  assert.match(d, /drawArea/, 'content area morph, lekha laf dey na');
});

test('video screen scroll: canvas pan-y, frame handle shudhu box-e none', () => {
  const flow = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  const css = readFileSync('src/index.css','utf8');
  assert.match(flow, /touchAction: 'pan-y'/);
  assert.doesNotMatch(flow, /touchAction: step === 0 \? 'none'/);
  assert.match(flow, /cm-frame-handle/);
  assert.match(flow, /onPointerDown=\{onFramePointerDown\}/);
  assert.match(css, /\.cm-frame-handle\{[^}]*touch-action:none/);
  assert.match(css, /\.cm-el-hit\{[^}]*touch-action:none/);
  assert.match(flow, /cm-el-hit/, 'element dhore vertical tanleo norbe');
});

test('refresh restore: home na, eki step/template/model/JSON/topic/time', () => {
  const flow = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  for (const k of ['restoring','setRestoring(false)','providerId: provider.id',
    'saved?.providerId','atHome','latestStateRef','Select video again',
    'list[0].state']) assert.ok(flow.includes(k), k);
  assert.doesNotMatch(flow, /applySavedState\(saved, savedRec\.meta\.id\); setStep\(0\)/,
    'boro video holeo step home-e na');
  // localStorage sathe sathe save, 500ms debounce-e step haray na
  assert.match(flow, /saveProjectState\(state\);\s+const t = setTimeout/);
});

test('Class Shorts example format: banner 20% video 56.5% strip 23.5%, logo+headline, strip subtitle', async () => {
  const { classClipRect, classContentArea, classBoxVariant, classZoomFactor, classBannerPalette,
    classHeadlineLines, classBadgeText, CLASS_BANNER_H, CLASS_VIDEO_H, CLASS_STRIP_Y,
    CLASS_SUBTITLE_Y, STAGE_H } = await import('../src/cutmaster/sceneDraw.ts');
  // Ratio example mepe: 20 / 56.5 / 23.5
  assert.ok(Math.abs(CLASS_BANNER_H / STAGE_H - 0.20) < 0.01, 'top box ~20%');
  assert.ok(Math.abs(CLASS_VIDEO_H / STAGE_H - 0.565) < 0.01, 'video ~56.5%');
  assert.ok(Math.abs((STAGE_H - CLASS_STRIP_Y) / STAGE_H - 0.235) < 0.01, 'bottom box ~23.5%');
  const r = classClipRect(1920, 1080, { type: 'full' });
  assert.equal(r.w, 720, 'class video pura width');
  assert.ok(Math.abs(r.w / r.h - 16 / 9) < 0.01, 'video kata na contain');
  assert.ok(r.y >= CLASS_BANNER_H && r.y + r.h <= CLASS_STRIP_Y, 'video majher section-e');
  const area = classContentArea(r);
  assert.ok(area.y > r.y + r.h && area.y + area.h <= CLASS_SUBTITLE_Y, 'element video niche, subtitle upore');
  assert.ok(CLASS_SUBTITLE_Y > CLASS_STRIP_Y && CLASS_SUBTITLE_Y < STAGE_H - 60, 'subtitle strip majhe safe zone');
  assert.deepEqual(classHeadlineLines('লাইগার আর খচ্চর উর্বর না কেন?'),
    ['লাইগার আর খচ্চর', '“উর্বর না কেন?”'], 'headline 2 line quote shoho');
  assert.equal(classBadgeText('মনে'), 'মনে রাখো');
  assert.equal(classBadgeText('গুরুত্বপূর্ণ'), 'গুরুত্বপূর্ণ!');
  assert.ok(classBannerPalette('x').bannerFrom.startsWith('#'), 'banner colour vary palette');
  assert.equal(classBoxVariant('কোষ বিভাজন'), classBoxVariant('কোষ বিভাজন'), 'ek video ek variant');
  assert.ok(classZoomFactor({ type: 'counter' }, 0.5) > 1.1, 'relevant ongsho zoom');
  const d = readFileSync('src/cutmaster/sceneDraw.ts','utf8');
  assert.match(d, /drawAtlasLogo/, 'logo icon shoho banner-e');
  assert.match(d, /classTheme\?\.topColor/, 'top box colour changeable');
  assert.match(d, /classTheme\?\.bottomColor/, 'bottom box colour changeable');
  assert.match(d, /subHighlightColor/, 'subtitle highlight changeable');
  assert.doesNotMatch(d, /blur\(22px\) saturate/, 'blur bg na, solid banner/strip');
  const flow = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  assert.match(flow, /Top box colour/); assert.match(flow, /Bottom box colour/);
  assert.match(flow, /Topic font colour/); assert.match(flow, /Subtitle highlight colour/);
  assert.match(flow, /classTheme/, 'theme save/refresh preserve');
});

test('Template 3 Guidelines: serial 3, saved bg music default, ducking', async () => {
  const { EDIT_TEMPLATES, TEMPLATE_CONFIGS, SAVED_MUSIC } =
    await import('../src/cutmaster/templates/index.ts');
  assert.deepEqual(EDIT_TEMPLATES[2], { serial: 3, id: 'guidelines', name: 'Guidelines' });
  const cfg = TEMPLATE_CONFIGS.find((c) => c.id === 'guidelines');
  assert.equal(cfg.guidelines, true);
  assert.ok(SAVED_MUSIC.length >= 5, 'saved music list');
  assert.ok(SAVED_MUSIC.every((m) => m.src.startsWith('/music/')), 'saved track src');
  const flow = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  assert.match(flow, /setMusicMode\('saved'\)/, 'Guidelines-e saved music default');
  assert.match(flow, /Saved music/, 'Sound tab-e saved music select');
  assert.match(flow, /musicVol \/ 100\) \* 0\.25/, 'voice niche ducking');
  const d = readFileSync('src/cutmaster/sceneDraw.ts','utf8');
  assert.match(d, /style\.guidelines/, 'logo corner + subtitle highlight');
});

test('preview kalo na: canvas remount-e notun ctx, hidden video na, draw fallback', () => {
  const flow = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  const css = readFileSync('src/index.css','utf8');
  assert.match(flow, /ctxCanvasRef\.current !== canvas/, 'remount hole notun ctx, detached canvas-e aka na');
  assert.doesNotMatch(flow, /desynchronized: true/, 'Android kalo frame karon bad');
  assert.match(flow, /contextlost/, 'context hariye gele recover');
  assert.match(flow, /cm-source-video/);
  assert.doesNotMatch(flow, /<video ref=\{videoRef\}[^>]*className="hidden"/, 'hidden video frame kalo');
  assert.match(css, /\.cm-source-video\{[^}]*opacity:0\.01/);
  assert.match(flow, /Draw fail holeo kalo na/);
});

test('video screen expand: 2 dike faka kom, pray full width', () => {
  const css = readFileSync('src/index.css','utf8');
  assert.match(css, /\.cm-preview-col\{ padding:10px 4px/);
  assert.match(css, /\.cm-preview-wrap \{ position: relative; width: min\(100%, 620px\)/);
  assert.match(css, /aspect-ratio: 9 \/ 16/);
});

test('network mismatch: card choto, label star dhake na, tofu icon na, counter fit', async () => {
  const { overlayArea, networkLayout, resolveNodeIcon, KNOWN_NODE_ICONS } =
    await import('../src/cutmaster/sceneDraw.ts');
  const mk = (type, payload={}, lines=[{words:[{t:'x'}]}]) =>
    ({ id:type, index:0, type, start:0, end:3, transcript:'x', lines, payload });
  const net = overlayArea(mk('network', { nodes:[{icon:'book',label:'Physics'}] }));
  assert.ok(net.h <= 460, 'network card content-fit, label overlap na: ' + net.h);
  assert.ok(net.w <= 600 && net.y >= 1280 * 0.5, 'pashe choto, buker niche');
  const counter = overlayArea(mk('counter', { to:100, suffix:'%' }));
  assert.ok(counter.h <= 360, 'counter card choto: ' + counter.h);
  // 3 node: Physics upore, label upore — centre star label dhakbe na
  const lay = networkLayout(net, 3, 86);
  const topLabel = lay.labels[0];
  assert.ok(topLabel.y + topLabel.h < lay.pts[0].y - lay.nodeR + 4, 'uporer label node-er upore');
  for (const lab of lay.labels) {
    const overlapX = lab.x < lay.cx + lay.centreR && lab.x + lab.w > lay.cx - lay.centreR;
    const overlapY = lab.y < lay.cy + lay.centreR && lab.y + lab.h > lay.cy - lay.centreR;
    assert.ok(!(overlapX && overlapY), 'label centre star dhake na');
    assert.ok(lab.x >= 0 && lab.x + lab.w <= 720, 'label screen-er vitore');
  }
  for (let n = 2; n <= 5; n++) {
    const l = networkLayout(net, n, 86);
    for (const lab of l.labels) {
      const ox = lab.x < l.cx + l.centreR && lab.x + lab.w > l.cx - l.centreR;
      const oy = lab.y < l.cy + l.centreR && lab.y + lab.h > l.cy - l.centreR;
      assert.ok(!(ox && oy), n + ' node label star dhake na');
    }
  }
  // Tofu na: subject icon aka shape, emoji/unknown -> star
  assert.equal(resolveNodeIcon('book', 'Physics'), 'atom');
  assert.equal(resolveNodeIcon('book', 'Biology'), 'leaf');
  assert.equal(resolveNodeIcon('book', 'Chemistry'), 'flask');
  assert.equal(resolveNodeIcon('🧬', 'কোষ'), 'star');
  assert.equal(resolveNodeIcon('⚛️', 'Physics'), 'atom');
  assert.ok(KNOWN_NODE_ICONS.has('atom') && KNOWN_NODE_ICONS.has('flask'));
  const d = readFileSync('src/cutmaster/sceneDraw.ts','utf8');
  assert.match(d, /case 'atom'/); assert.match(d, /case 'leaf'/); assert.match(d, /case 'flask'/);
  assert.match(d, /counterMaxW = crad \* 1\.58/, '100% britter vitore fit');
  assert.match(d, /resolveNodeIcon\(node\.icon, node\.label\)/);
  assert.doesNotMatch(d, /labelLines = wrapLines\(ctx, node\.label/, 'network label wrap/kata na, 1 line shrink');
});

test('balance + font contrast: lekha/screen majhe, halka bg-te dark font', async () => {
  const { balancedContentArea, videoRect, contrastTextColor, readableAccent, isLightColor } =
    await import('../src/cutmaster/sceneDraw.ts');
  const top = { type:'full', payload:{ position:'top' }, lines:[{words:[{t:'x'}]}] };
  const area = balancedContentArea(top);
  assert.ok(area.y <= 80 && area.y + area.h <= 340, 'text-top caption band upore, mukh dhake na');
  const fr = { mode:'ring', ringSize:59, zoom:1, offsetX:0, offsetY:0 };
  const r = videoRect('ring', top, fr);
  assert.ok(r.y + r.h > area.y + area.h, 'screen band-er nicheo ache');
  assert.ok(r.y + r.h <= 1280 - 180, 'screen ekdom niche na');
  // Studio halka bg: dark font; dark bg: light font
  assert.equal(contrastTextColor('#F4F4F5', '#FFFFFF'), '#17181C');
  assert.equal(contrastTextColor('#070B1E', '#17181C'), '#FFFFFF');
  assert.equal(contrastTextColor('#F4F4F5', '#17181C'), '#17181C');
  assert.ok(isLightColor('#FFFFFF') && !isLightColor('#070B1E'));
  assert.notEqual(readableAccent('#C6F01C', '#F4F4F5'), '#C6F01C', 'halka accent halka bg-te dark hobe');
  const d = readFileSync('src/cutmaster/sceneDraw.ts','utf8');
  assert.match(d, /contrastTextColor\(bgCol, style\.colors\.fg\)/);
  assert.doesNotMatch(d, /y: 70, w: STAGE_W - 96, h: 300/, 'lekha ekdom upore area nai');
});

test('word animation portion: inline icon na, real segment exact word time-e', async () => {
  const { wordAnimations, activeWordAnimation, wordAnimationRect, spokenNumber } =
    await import('../src/cutmaster/sceneDraw.ts');
  const { sfxForScene } = await import('../src/cutmaster/sfx.ts');
  const mk = (words, start=10, end=14) => ({ id:'x', index:0, type:'full', start, end,
    transcript:words.join(' '), lines:[{words:words.map(t=>({t}))}], payload:{} });
  const timed = (words, start=10) => words.map((word,i)=>({ n:i, word, start:start+i*0.5, end:start+i*0.5+0.4 }));
  // Screenshot case: onek beshi upokar -> ekta graph portion, beshi word-er somoy
  const words1 = ['আসসালামু','আলাইকুম','অনেক','বেশি','উপকার','হবে'];
  const a1 = wordAnimations(mk(words1), timed(words1));
  assert.equal(a1.length, 1, 'eki kind ekta portion-i');
  assert.equal(a1[0].kind, 'up');
  assert.equal(a1[0].word, 'বেশি');
  assert.ok(Math.abs(a1[0].start - 1.5) < 0.01, 'exact spoken word time: ' + a1[0].start);
  assert.equal(activeWordAnimation(a1, 1.4), null, 'word ashar age portion na');
  assert.equal(activeWordAnimation(a1, 1.5).kind, 'up');
  // SFX-o thik oi moment-e
  const riser = sfxForScene(mk(words1), false, timed(words1)).find(e=>e.kind==='riser');
  assert.ok(riser && Math.abs(riser.at - 11.5) < 0.01, 'SFX exact word moment-e: ' + riser?.at);
  // Platform badge, poriborton change, tick, number counter
  assert.equal(wordAnimations(mk(['Telegram','channel']), timed(['Telegram','channel']))[0].platform, true);
  assert.equal(wordAnimations(mk(['পরিবর্তন','আসবে']), timed(['পরিবর্তন','আসবে']))[0].kind, 'swap');
  assert.equal(wordAnimations(mk(['সঠিক','উত্তর']), timed(['সঠিক','উত্তর']))[0].kind, 'check');
  const num = wordAnimations(mk(['২৫টা','ফ্রি']), timed(['২৫টা','ফ্রি']));
  assert.equal(spokenNumber('২৫'), 25);
  assert.ok(num.some(a=>a.kind==='gift'), 'free gift portion');
  const num2 = wordAnimations(mk(['25','marks']), timed(['25','marks']));
  assert.equal(num2[0].kind, 'counter'); assert.equal(num2[0].value, 25);
  // Portion card: content-fit, face-er niche, screen-er vitore
  const rect = wordAnimationRect({ x:48, y:742, w:624, h:406 });
  assert.ok(rect.y >= 900 && rect.y + rect.h <= 1160, 'portion lekhar niche, subtitle-er upore');
  assert.ok(rect.w <= 460 && rect.h <= 158, 'boro faka card na');
  assert.ok(rect.x >= 0 && rect.x + rect.w <= 720);
  // Inline icon code nai, portion draw ache
  const d = readFileSync('src/cutmaster/sceneDraw.ts','utf8');
  assert.doesNotMatch(d, /pIcon/, 'word-er majhe inline icon nai');
  assert.doesNotMatch(d, /wordIcon\(w\.t\)/, 'lekhar width-e icon-er jayga nai');
  assert.match(d, /function drawWordAnimation/);
  assert.match(d, /wordAnimations\(scene, s\.words\)/);
  assert.match(d, /Graph portion: bar bare/);
  assert.match(d, /Before-after change portion/);
  const flow = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  assert.match(flow, /sfxSchedule\(st\.scenes, st\.words\)/, 'SFX exact timing words shoho');
});

test('scene list one row compact + button text-fit size', () => {
  const flow = readFileSync('src/cutmaster/CutMasterFlow.tsx','utf8');
  const css = readFileSync('src/index.css','utf8');
  assert.match(flow, /cm-scene-row/, 'scene card compact row');
  assert.match(flow, /cm-scene-line/, 'sob ek row-te');
  assert.match(flow, /cm-scene-preview/, 'transcript 1 line preview truncate');
  assert.doesNotMatch(flow, />Remove scene<\/button>/, 'boro Remove scene button na');
  assert.match(flow, /aria-label=\{'Remove scene ' \+ \(s\.index \+ 1\)\}/, 'Remove aria thakbe');
  assert.match(css, /\.cm-scene-preview\{[^}]*text-overflow:ellipsis/, 'preview truncate');
  assert.match(css, /\.cm-scene-line\{[^}]*flex-wrap:nowrap/, 'row wrap hobe na');
  assert.match(css, /width: fit-content/, 'button text jototuk totutuk');
  assert.match(css, /min-height: 34px/, 'button height chikon, tap minimum');
  assert.match(css, /\.cm-btn-sm\{ min-height:30px; padding:2px 8px/, 'scene button aro choto');
});

test('Animation 24/24 layout apply + current highlight + render distinct', async () => {
  const { currentLayoutId } = await import('../src/cutmaster/cutJson.ts');
  const { drawSceneFrame } = await import('../src/cutmaster/sceneDraw.ts');
  const base = {
    id: 's1', index: 0, type: 'full', start: 0, end: 4,
    transcript: '২৫টা ফ্রি মডেল টেস্ট সবার জন্য আছে',
    lines: [{ words: [{ t: '২৫টা', x: true }, { t: 'ফ্রি' }] }, { words: [{ t: 'মডেল', k: true }, { t: 'টেস্ট' }] }],
    wordStart: 0, wordEnd: 6, layout: 'full', payload: { type: 'full', at: 0 },
  };
  const signatures = new Set();
  for (const def of SCENE_LAYOUTS) {
    const sc = applySceneLayout(base, def);
    assert.equal(sc.layoutName, def.id, def.id);
    assert.equal(currentLayoutId(sc), def.id, def.id + ' current');
    assert.ok(layoutsForScene(sc).some((l) => l.id === def.id), def.id + ' picker-e ache');
    const texts = []; let ops = 0;
    const grad = { addColorStop() {} };
    const ctx = new Proxy({}, {
      get(_t, prop) {
        if (prop === 'measureText') return (t) => ({ width: String(t).length * 22 });
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => grad;
        if (prop === 'canvas') return { width: 720, height: 1280 };
        return (...args) => { ops++; texts.push(prop + ':' + args.map((a) => typeof a === 'number' ? Math.round(a) : String(a)).join(',')); };
      },
      set() { return true; },
    });
    drawSceneFrame(ctx, {
      video: null, poster: null, time: 1.4, duration: 4, scene: sc,
      style: getStyle('reel-edit'), accent: '#C6F01C',
      framing: { mode: 'ring', ringSize: 33, zoom: 0.84, offsetX: 0, offsetY: 0 },
      words: [], showSubtitle: false, textScale: 1, progress: 0.35, overlays: [],
    });
    assert.ok(ops > 25, def.id + ' render ops ' + ops);
    signatures.add(texts.join('|'));
  }
  assert.ok(signatures.size >= 21, 'layout gula alada render: ' + signatures.size + '/24');
});

test('JSON type alias number/message/icon coerce na', () => {
  const json = JSON.stringify({
    style: 'reel', lang: 'bn', title: 't',
    words: Array.from({ length: 18 }, (_, i) => [i, 'শব্দ' + i, Math.floor(i / 6) + 1]),
    remove: [],
    scenes: [
      { type: 'number', at: 0, to: 25, lines: [{ t: '২৫টা', k: 'x' }] },
      { type: 'message', at: 'w6', messages: [{ t: 'হ্যালো' }], lines: [{ t: 'হ্যালো' }] },
      { type: 'icon', at: 'w12', nodes: [{ icon: 'star', label: 'ATLAS' }], lines: [{ t: 'ATLAS' }] },
    ],
  });
  const parsed = parseCutJson(json);
  assert.equal(parsed.ok, true);
  const { scenes } = resolveScenes(parsed.script, splitParts(9, []), 9, []);
  assert.deepEqual(scenes.map((s) => s.type), ['counter', 'chat', 'network']);
  assert.deepEqual(scenes.map((s) => s.layoutName), ['number', 'message', 'icon']);
});

test('Overlap zero: animation zone vs subtitle zone tin template-ei alada', async () => {
  const { templateZones, rectsOverlap, classContentArea, classClipRect, CLASS_SUBTITLE_Y } =
    await import('../src/cutmaster/sceneDraw.ts');
  for (const t of ['class', 'normal', 'guidelines']) {
    const z = templateZones(t);
    assert.equal(rectsOverlap(z.animation, z.subtitle), false, t);
    assert.ok(z.animation.y + z.animation.h <= z.subtitle.y, t + ' animation subtitle-er upore sesh');
  }
  // Screenshot scene: portrait video + steps — area subtitle line-e dhukbe na
  const rect = classClipRect(720, 1280, null);
  const area = classContentArea(rect);
  assert.ok(area.y + area.h < CLASS_SUBTITLE_Y - 36, 'steps subtitle overlap na');
  const d = readFileSync('src/cutmaster/sceneDraw.ts', 'utf8');
  assert.match(d, /blur\(30px\)/, 'pillarbox blurred fill');
  assert.match(d, /logoImg/, 'real logo asset');
  assert.ok(!d.includes('পড়াশোনা হোক গোছানো'), 'andaji drawn logo nai');
});

test('Send direct app intent: chooser na, package + EXTRA_TEXT + fallback', async () => {
  const { androidSendIntent, PROVIDER_PACKAGES } = await import('../src/cutmaster/cutJson.ts');
  assert.equal(PROVIDER_PACKAGES.gemini, 'com.google.android.apps.bard');
  const url = androidSendIntent(PROVIDER_PACKAGES.gemini, 'prompt text', 'https://gemini.google.com/app?q=x');
  assert.match(url, /action=android\.intent\.action\.SEND/);
  assert.match(url, /package=com\.google\.android\.apps\.bard/);
  assert.match(url, /S\.android\.intent\.extra\.TEXT=prompt%20text/);
  assert.match(url, /S\.browser_fallback_url=/);
  const f = readFileSync('src/cutmaster/CutMasterFlow.tsx', 'utf8');
  assert.match(f, /androidSendIntent\(pkg, prompt, httpsUrlDirect\)/);
});

test('Font set + real logo + sample + drawer nav', async () => {
  const f = readFileSync('src/cutmaster/CutMasterFlow.tsx', 'utf8');
  for (const name of ['Hind Siliguri', 'Baloo Da 2', 'Noto Serif Bengali', 'Tiro Bangla', 'Galada', 'Mina']) {
    assert.ok(f.includes(name), name);
  }
  assert.match(f, /document\.fonts\.load/, 'font load confirm kore apply');
  assert.match(f, /Headline font/);
  assert.match(f, /Try a sample video \(1 min\)/);
  assert.match(f, /\/sample-1min\.mp4/, '1 minute sample always asset');
  assert.match(f, /\/logo-real\.png/, 'canvas real logo notun filename (cache-bust)');
  assert.match(f, /\/logo-real-icon\.png/);
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /\/app-logo\.png/, 'header-e app logo');
  assert.ok(!app.includes('src="/logo-real.png"'), 'header-e boro real logo na');
  // Purono orange logo asset/reference kothao nai (phone cache-e atke chilo)
  for (const old of ['/logo.png','/logo-transparent.png','/logo-icon.png','/logo-icon-transparent.png','logo.webp']) {
    assert.ok(!f.includes(old) && !app.includes(old), 'purono logo ref nai: ' + old);
  }
  const { existsSync, readFileSync: rf } = await import('node:fs');
  for (const old of ['public/logo.png','public/logo-transparent.png','public/logo.webp','public/logo-icon.png','public/logo-icon-transparent.png','public/logo-icon.webp']) {
    assert.equal(existsSync(old), false, 'purono asset delete: ' + old);
  }
  const { createHash } = await import('node:crypto');
  const md5 = createHash('md5').update(rf('public/logo-real.png')).digest('hex');
  assert.equal(md5, '8dcd39f5b8dae96e4c8ac3febd4ccefa', 'logo-real.png = asol sobuj logo (lms-1 hash)');
  const draw = readFileSync('src/cutmaster/sceneDraw.ts', 'utf8');
  assert.match(draw, /drawAtlasLogo\(ctx, s\.logoImg, 16, 22, 64\)/, 'Class banner real logo, tagline pora jay');
  const html = readFileSync('index.html', 'utf8');
  for (const fam of ['Noto+Serif+Bengali', 'Tiro+Bangla', 'Galada', 'Mina']) assert.ok(html.includes(fam), fam);
});

test('APK native bridge: Send direct app-e audio+prompt', async () => {
  const { bytesToBase64, nativeBridge, PROVIDER_PACKAGES } = await import('../src/cutmaster/cutJson.ts');
  const bytes = new Uint8Array(700000).map((_, i) => i % 251);
  assert.equal(bytesToBase64(bytes), Buffer.from(bytes).toString('base64'));
  assert.equal(nativeBridge({}), null);
  assert.equal(nativeBridge(null), null);
  const fake = { sendToApp: () => true };
  assert.equal(nativeBridge({ AtlasNative: fake }), fake);
  assert.equal(PROVIDER_PACKAGES.chatgpt, 'com.openai.chatgpt');
  assert.equal(PROVIDER_PACKAGES.claude, 'com.anthropic.claude');
  const f = readFileSync('src/cutmaster/CutMasterFlow.tsx', 'utf8');
  assert.match(f, /native\.sendToApp\(nativePkg, prompt, bytesToBase64\(bytes\)/);
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /\/atlas-video-editor\.apk/, 'Download app link');
  const java = readFileSync('android/app/src/main/java/com/atlas/videoeditor/MainActivity.java', 'utf8');
  assert.match(java, /Intent\.EXTRA_STREAM/);
  assert.match(java, /Intent\.EXTRA_TEXT/);
  assert.match(java, /i\.setPackage\(pkg\)/);
  assert.match(java, /FLAG_GRANT_READ_URI_PERMISSION/);
  assert.match(java, /ACTION_SEND_MULTIPLE/);
  assert.match(java, /setClipData\(clip\)/);
  assert.match(java, /grantUriPermission\(pkg, uri/);
  assert.match(java, /prompt\.txt/);
  const provider = readFileSync('android/app/src/main/java/com/atlas/videoeditor/ShareProvider.java', 'utf8');
  assert.match(provider, /MatrixCursor/);
  assert.match(provider, /DISPLAY_NAME/);
  assert.match(java, /addJavascriptInterface\(new Bridge\(\), "AtlasNative"\)/);
  const manifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
  assert.match(manifest, /package="com\.atlas\.videoeditor"/);
  assert.match(manifest, /android:label="ATLAS Video Editor"/);
  assert.match(manifest, /targetSdkVersion="34"/);
});

test('APK update smooth banner: version check + close chup', async () => {
  const { installedAppVersionCode, shouldShowAppUpdate } =
    await import('../src/cutmaster/cutJson.ts');
  // Browser-e bridge nai -> 0, popup kokhono na
  assert.equal(installedAppVersionCode({}, 'Mozilla Chrome'), 0);
  assert.equal(shouldShowAppUpdate(0, 2, 0), false);
  // Purono APK (bridge-e appVersionCode nai, UA 1.0) -> code 1
  const old = { AtlasNative: { sendToApp: () => true } };
  assert.equal(installedAppVersionCode(old, 'x AtlasVideoEditorApp/1.0'), 1);
  assert.equal(shouldShowAppUpdate(1, 2, 0), true);
  // Bridge na thakleo UA diye purono APK -> popup
  assert.equal(installedAppVersionCode({}, 'x AtlasVideoEditorApp/1.1'), 2);
  assert.equal(shouldShowAppUpdate(2, 4, 0), true);
  // Notun APK bridge theke code
  const now = { AtlasNative: { sendToApp: () => true, appVersionCode: () => 2 } };
  assert.equal(installedAppVersionCode(now, ''), 2);
  assert.equal(shouldShowAppUpdate(2, 2, 0), false);
  // Pore bola version-e chup, tar porer version-e abar
  assert.equal(shouldShowAppUpdate(1, 2, 2), false);
  assert.equal(shouldShowAppUpdate(1, 3, 2), true);
  const v = JSON.parse(readFileSync('public/app-version.json', 'utf8'));
  assert.equal(v.latestVersionCode, 10);
  assert.match(v.apkUrl, /atlas-video-editor\.apk$/);
  const manifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
  assert.match(manifest, /android:versionCode="10"/);
  assert.match(manifest, /android:versionName="1.9"/);
  const java = readFileSync('android/app/src/main/java/com/atlas/videoeditor/MainActivity.java', 'utf8');
  // Native blocking popup nai — smooth web banner-i ekmatro (2026-12-31)
  assert.doesNotMatch(java, /checkForUpdate/);
  assert.doesNotMatch(java, /New update ache/);
  assert.doesNotMatch(java, /lastPopupDay/); assert.match(java, /onResume/); assert.match(java, /downloadAndInstall/);
  // Send primary ACTION_SEND_MULTIPLE audio+prompt.txt (website share proof)
  assert.match(java, /Primary: ACTION_SEND_MULTIPLE audio \+ prompt\.txt/);
  // Pull-to-refresh: jekono jayga theke, header zone na (2026-12-31)
  assert.match(java, /class PullLayout extends FrameLayout/);
  assert.match(java, /onInterceptTouchEvent/);
  assert.doesNotMatch(java, /e\.getY\(\) < dp\(80\)/);
  assert.match(java, /setNoPullRect/); assert.match(java, /setPageAtTop/);
  assert.match(java, /streams\.add\(uri\); streams\.add\(puri\);/);
  assert.match(java, /appVersionCode\(\)/);
  // Pull-to-refresh: upor theke tan, scroll top + header zone shudhu
  assert.match(java, /PullLayout/); assert.match(java, /pageAtTop \|\| web\.getScrollY\(\) <= 1/);
  assert.match(java, /web\.reload\(\)/); assert.match(java, /Refresh hocche/);
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /app-version\.json/);
  assert.match(app, /shouldShowAppUpdate/);
  assert.match(app, /atlas-update-dismissed-code/); assert.match(app, /cm-update-banner/); assert.doesNotMatch(app, /role="dialog" aria-label="App update"/); assert.match(app, /visibilitychange/); assert.match(app, /atlas-check-update/);
});

test('Template 1 Normal: Sabbir punch zoom + Mohai card wipe', async () => {
  const { punchMoment, punchZoomFactor, cardWipeProgress, isNormalTemplate, invertFlash } =
    await import('../src/cutmaster/sceneDraw.ts');
  const scene = { id: 's1', index: 0, type: 'full', start: 10, end: 14, transcript: 'x',
    wordStart: 0, wordEnd: 2, payload: {},
    lines: [{ words: [{ t: 'মাত্র' }, { t: '২৫টা', x: true }] }] };
  const words = [{ n: 0, word: 'মাত্র', start: 10.2, end: 10.6 },
    { n: 1, word: '২৫টা', start: 11.0, end: 11.5 }];
  // Hero word bola-r moment-ei punch
  assert.equal(punchMoment(scene, words), 1.0);
  assert.equal(punchZoomFactor(scene, 0.5, words), 1);
  assert.ok(punchZoomFactor(scene, 1.2, words) > 1.5); // Sabbir 1.6x peak
  assert.equal(punchZoomFactor(scene, 2.2, words), 1);
  // Hero nai + full scene = punch nai
  assert.equal(punchMoment({ ...scene, lines: [{ words: [{ t: 'a' }] }] }, words), null);
  // Card wipe: prev thakle 0 theke 1, na thakle direct 1
  assert.equal(cardWipeProgress(false, 0), 1);
  assert.equal(cardWipeProgress(true, 0), 0);
  assert.ok(cardWipeProgress(true, 0.27) > 0.3 && cardWipeProgress(true, 0.27) < 0.7);
  assert.equal(cardWipeProgress(true, 0.6), 1);
  // Shudhu Normal template-e
  assert.equal(isNormalTemplate({}), true);
  assert.equal(isNormalTemplate({ classClip: true }), false);
  assert.equal(isNormalTemplate({ guidelines: true }), false);
  // Invert flash: shudhu playback-e sesh muhurte, pause/end-e normal
  const endScene = { ...scene, start: 56, end: 60 };
  assert.equal(invertFlash(endScene, 3.95, 60, true), true); // cholakalin flash
  assert.equal(invertFlash(endScene, 3.95, 60, false), false); // pause-e normal
  assert.equal(invertFlash(endScene, 4, 60, true), false); // sesh frame normal (export-o)
  assert.equal(invertFlash(endScene, 3.5, 60, true), false); // age na
  assert.equal(invertFlash(scene, 3.95, 60, true), false); // majher scene na
  const draw = readFileSync('src/cutmaster/sceneDraw.ts', 'utf8');
  assert.match(draw, /Sabbir punch zoom/); assert.match(draw, /Mohai card wipe/);
  const sfx = readFileSync('src/cutmaster/sfx.ts', 'utf8');
  assert.match(sfx, /card wipe SFX/); assert.match(sfx, /punch zoom SFX/);
});

test('Fresh video: notun upload-e ager JSON/scene carry na, Saved-e purono', () => {
  const flow = readFileSync('src/cutmaster/CutMasterFlow.tsx', 'utf8');
  // Eki video abar dileo duplicate bole atke thakbe na — fresh steps
  assert.doesNotMatch(flow, /duplicate copy বানানো হয়নি/);
  assert.match(flow, /Notun video dile fresh steps/);
  // Fresh branch-e sob edit state reset
  for (const s of ["setScenes([])", "setWords([])", "setJsonText('')", "setClassTheme({})",
    "setHistory([])", "setStep(0)", "setFraming(FACE_SAFE_DEFAULT)"]) {
    assert.ok(flow.includes(s), s);
  }
  // Saved theke Edit / pending holei shudhu purono kaj
  assert.match(flow, /applySavedState\(pending\.state, pending\.id\)/);
  assert.match(flow, /openSavedProject/);
  // Sample readymade alada: sample JSON boshe editor khule
  assert.match(flow, /loadSample/);
  assert.match(flow, /setJsonText\(sampleJsonText\(templateId\)\)/);
});

test('Overlap na + main screen beshi choto na: sob layout bounding box', async () => {
  const { boxGeometry, videoRect, sceneArea, rectsOverlap, NORMAL_SUBTITLE_Y } =
    await import('../src/cutmaster/sceneDraw.ts');
  const fr = (ringSize) => ({ mode: 'ring', ringSize, zoom: 1, offsetX: 0, offsetY: 0 });
  const subtitle = { x: 24, y: NORMAL_SUBTITLE_Y - 36, w: 720 - 48, h: 72 };
  for (const rs of [10, 33, 59, 60]) {
    // Reels screen: phone frame boro, centre, content/subtitle overlap na
    const mob = boxGeometry('mobile', rs);
    assert.ok(mob.w >= 392 && mob.h >= 690, 'mobile boro rs=' + rs);
    assert.ok(Math.abs(mob.x + mob.w / 2 - 360) < 1, 'mobile centre');
    const mobArea = sceneArea('mobile', rs);
    assert.equal(rectsOverlap(mob, mobArea), false, 'mobile video/content overlap na');
    assert.equal(rectsOverlap(mobArea, subtitle), false, 'mobile content/subtitle overlap na');
    // Ring main screen floor
    const ring = videoRect('ring', { type: 'checks', payload: {} }, fr(rs));
    assert.ok(ring.w >= 372 && ring.h >= 430, 'ring boro rs=' + rs);
    const ringArea = sceneArea('ring', rs, { type: 'checks' });
    assert.equal(rectsOverlap(ring, ringArea), false, 'ring video/content overlap na');
    assert.equal(rectsOverlap(ringArea, subtitle), false, 'ring content/subtitle overlap na');
    // Crowd/network circular-o choto na
    const circ = videoRect('ring', { type: 'network', payload: {} }, fr(rs));
    assert.ok(circ.w >= 308, 'circular boro rs=' + rs);
    // Side text: screen bame boro, lekha dane, overlap na
    const side = boxGeometry('square-left', rs);
    assert.ok(side.w >= 340 && side.h >= 540, 'side screen boro rs=' + rs);
    const sideArea = sceneArea('square-left', rs);
    assert.equal(rectsOverlap(side, sideArea), false, 'side video/text overlap na');
    assert.equal(rectsOverlap(sideArea, subtitle), false, 'side text/subtitle overlap na');
  }
});

test('Screen always choto na: relevant animation-ei choto, moderate', async () => {
  const { assignModerateLayouts, sceneVideoMode, sceneNeedsSmallScreen } =
    await import('../src/cutmaster/sceneDraw.ts');
  const mk = (type, i, extra = {}) => ({ id: 's' + i, index: i, type, start: i * 3, end: i * 3 + 3,
    transcript: 'x', lines: [{ words: [{ t: 'x' }] }], payload: {}, layout: 'full', ...extra });
  // Full scene kokhono auto choto na
  const fulls = assignModerateLayouts(Array.from({ length: 15 }, (_, i) => mk('full', i)));
  assert.ok(fulls.every((s) => s.layout === 'full'), 'full scene-e screen boro');
  // Relevant animation scene majhe majhe choto, porpor na, beshir bhag full
  const mixed = assignModerateLayouts(Array.from({ length: 15 }, (_, i) =>
    mk(i % 2 ? 'steps' : 'full', i)));
  const smallIdx = mixed.map((s, i) => s.layout === 'ring' ? i : -1).filter((i) => i >= 0);
  assert.ok(smallIdx.length >= 1 && smallIdx.length <= 5, 'moderate frequency: ' + smallIdx);
  assert.ok(smallIdx.every((i) => mixed[i].type !== 'full'), 'shudhu relevant animation-e choto');
  for (let k = 1; k < smallIdx.length; k++) assert.ok(smallIdx[k] - smallIdx[k - 1] >= 3, 'porpor choto na');
  // Explicit user layout hubuhu thakbe
  const explicit = assignModerateLayouts([mk('full', 0), mk('full', 1, { layout: 'mobile', layoutName: 'reels-screen' })]);
  assert.equal(explicit[1].layout, 'mobile');
  // Legacy auto ring full scene-e render-e full hobe
  const fr = { mode: 'ring', ringSize: 33, zoom: 1, offsetX: 0, offsetY: 0 };
  assert.equal(sceneVideoMode(mk('full', 0, { layout: 'ring' }), fr), 'full');
  assert.equal(sceneVideoMode(mk('steps', 0, { layout: 'ring' }), fr), 'ring');
  assert.equal(sceneNeedsSmallScreen(mk('full', 0)), false);
  assert.equal(sceneNeedsSmallScreen(mk('chart', 0)), true);
});

test('Sample readymade: prompt+JSON, template choose korlei editor', async () => {
  const { SAMPLE_WORDS, SAMPLE_PARTS, SAMPLE_DURATION, sampleJsonText } =
    await import('../src/cutmaster/sample.ts');
  const { parseCutJson, resolveScenes, splitParts, buildCutPrompt } =
    await import('../src/cutmaster/cutJson.ts');
  // Asol kotha: fake repeat na, bipod/motivation kotha ache
  const text = SAMPLE_WORDS.map((w) => w.word).join(' ');
  assert.match(text, /বিপদের সময় খুব কম মানুষই/);
  assert.match(text, /নিজের গতিতে আগায় যেতে হবে/);
  assert.match(text, /তুলনা করা যাবে না/);
  assert.ok(SAMPLE_WORDS.length > 120, '60s-e proper word count');
  assert.equal(SAMPLE_PARTS, splitParts(SAMPLE_DURATION, []).length);
  assert.ok(SAMPLE_WORDS.every((w, i) => w.n === i && w.part >= 1 && w.part <= SAMPLE_PARTS));
  // Proper prompt readymade
  const prompt = buildCutPrompt({ parts: SAMPLE_PARTS, templateId: 'normal' });
  assert.match(prompt, new RegExp(`split into ${SAMPLE_PARTS} parts`));
  // Prottek template-e JSON parse + resolve, editor scene ready
  for (const tid of ['normal', 'class-shorts', 'guidelines']) {
    const parsed = parseCutJson(sampleJsonText(tid));
    assert.equal(parsed.ok, true, tid + ' JSON parse');
    assert.equal(parsed.script.topic, 'নিজের গতিতে আগাও');
    const r = resolveScenes(parsed.script, splitParts(SAMPLE_DURATION, []), SAMPLE_DURATION, []);
    assert.ok(r.scenes.length >= 14, tid + ' scene count');
    assert.equal(r.scenes[0].start, 0);
    assert.ok(r.scenes[r.scenes.length - 1].end <= SAMPLE_DURATION + 0.01);
    assert.ok(r.timedWords.length === SAMPLE_WORDS.length);
  }
  // Flow: Try sample -> template choose -> editor, majhe step nai
  const f = readFileSync('src/cutmaster/CutMasterFlow.tsx', 'utf8');
  assert.match(f, /Copy sample prompt/);
  assert.match(f, /Copy sample JSON/);
  assert.match(f, /Sample ready — video, prompt ar JSON readymade\. Template choose korlei editor khulbe/);
  assert.match(f, /if \(sampleMode\) \{ openSampleEditor\(t\.id\); return; \}/);
  const load = f.slice(f.indexOf('const loadSample'), f.indexOf('const applyAiJson'));
  assert.ok(!load.includes('finishScenes'), 'Try sample-e direct editor na, age template choose');
  assert.match(load, /cm-template/);
  assert.match(f, /aria-label="Sample template"/, 'editor-e template bodlano jay, editor-ei thake');
});

test('fresh edit steps: Edit a video -> 7 step, current highlight, fresh reset', async () => {
  const { FRESH_EDIT_STEPS, freshEditStepIndex } = await import('../src/cutmaster/cutJson.ts');
  assert.deepEqual([...FRESH_EDIT_STEPS],
    ['Template choose', 'Video upload', 'Frame', 'Model Send', 'JSON paste', 'Edit', 'MP4']);
  const base = { templateChosen: false, fileLoaded: false, step: 0, sentToAi: false, hasScenes: false, exporting: false };
  assert.equal(freshEditStepIndex(base), 0, 'Template choose');
  assert.equal(freshEditStepIndex({ ...base, templateChosen: true }), 1, 'Video upload');
  assert.equal(freshEditStepIndex({ ...base, templateChosen: true, fileLoaded: true }), 2, 'Frame');
  assert.equal(freshEditStepIndex({ ...base, fileLoaded: true, step: 1 }), 3, 'Model Send');
  assert.equal(freshEditStepIndex({ ...base, fileLoaded: true, step: 1, sentToAi: true }), 4, 'JSON paste');
  assert.equal(freshEditStepIndex({ ...base, fileLoaded: true, step: 2, hasScenes: true }), 5, 'Edit');
  assert.equal(freshEditStepIndex({ ...base, fileLoaded: true, step: 2, hasScenes: true, exporting: true }), 6, 'MP4');
  const f = readFileSync('src/cutmaster/CutMasterFlow.tsx', 'utf8');
  assert.match(f, /onClick=\{startFreshEdit\}/, 'Edit a video fresh shuru');
  assert.match(f, /aria-label="Fresh edit steps"/);
  const start = f.slice(f.indexOf('const startFreshEdit'), f.indexOf('/* ---------- upload'));
  for (const r of ['setSampleMode(false)', 'setFile(null)', 'setScenes([])', "setJsonText('')", 'setTemplateChosen(false)', 'setSentToAi(false)']) {
    assert.ok(start.includes(r), 'fresh reset: ' + r);
  }
});

test('home fresh: edit -> home -> ager video nai, Saved niche, Edit a video fresh steps', () => {
  const f = readFileSync('src/cutmaster/CutMasterFlow.tsx', 'utf8');
  const home = f.slice(f.indexOf('const home ='), f.indexOf("window.addEventListener('atlas-editor-menu'"));
  for (const r of ['setFile(null)', "setUrl((old)", 'setScenes([])', 'setWords([])',
    "setJsonText('')", 'setSampleMode(false)', 'setProjectId(null)',
    'saveProjectState({ atHome: true, step: 0 })', 'listSavedProjects().then(setSavedProjects)']) {
    assert.ok(home.includes(r), 'home clear: ' + r);
  }
  // Refresh home-e holeo ager video fire ashbe na
  assert.match(f, /if \(saved\?\.atHome\) return;/, 'atHome refresh fresh');
  // Saved list home-er niche (upload section-er pore), Edit-e purono kaj
  assert.ok(f.indexOf('id="cm-saved"') > f.indexOf('id="cm-upload"'), 'Saved niche');
  assert.match(f, /onClick=\{\(\) => void openSavedProject\(item\)\}>Edit/, 'Saved Edit khule');
  // Edit a video fresh steps
  assert.match(f, /onClick=\{startFreshEdit\}/, 'Edit a video fresh');
  assert.match(f, /aria-label="Fresh edit steps"/, 'fresh step bar');
});

test('auto: TinyASR word clean + bn number word + scene rule + JSON roundtrip', async () => {
  const { cleanAsrWords } = await import('../src/cutmaster/autoAsr.ts');
  const { autoScriptJson, bnNumber } = await import('../src/cutmaster/cutJson.ts');
  const timed = cleanAsrWords([
    { text: ' তোমার', start: 0, end: 0.04 },
    { text: '।', start: 0.1, end: 0.1 },
    { text: 'দুই', start: 1, end: 1.2 },
    { text: 'লাখ', start: 1.2, end: 1.5 },
  ], 60);
  assert.equal(timed.length, 3);
  assert.equal(timed[0].n, 0);
  assert.ok(timed[0].end > timed[0].start);
  assert.equal(bnNumber('দুই লাখ'), 200000);
  assert.equal(bnNumber('২৫টা'), 25);
  // Scene rule: number -> counter, barha -> chart, porpor eki na
  const mk = (ws) => ws.map((word, i) => ({ n: i, word, start: i * 0.4, end: i * 0.4 + 0.3 }));
  const words = mk(('আজকে কথা বলব ঠিক আছে মন দিয়ে শোনো সবাই এখন আমরা দুই লাখ সদস্য হয়েছি আলহামদুলিল্লাহ ' +
    'তারপর আস্তে আস্তে আগায় যেতে হবে নিজের গতিতে প্রতিদিন একটু একটু করে সামনে এগিয়ে যাও ঠিক আছে').split(' '));
  const scenes = autoScenesFromWords(words, 30);
  assert.ok(scenes.length >= 3);
  assert.equal(scenes[0].type, 'full');
  for (let i = 1; i < scenes.length; i++) {
    if (scenes[i].type !== 'full') assert.notEqual(scenes[i].type, scenes[i - 1].type);
  }
  const json = autoScriptJson(words, scenes, splitParts(30, []), 'Auto test');
  const parsed = parseCutJson(json);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.script.words.length, words.length);
  assert.equal(parsed.script.scenes.length, scenes.length);
  const f = readFileSync('src/cutmaster/CutMasterFlow.tsx', 'utf8');
  assert.match(f, /Auto edit korun/);
  assert.match(f, /transcribeBangla/);
  assert.match(f, /Gemini lagbe na/);
});

test('Shawon rapid-fire sorano, ager system ache', async () => {
  const { readFileSync } = await import('node:fs');
  const draw = readFileSync(new URL('../src/cutmaster/sceneDraw.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(draw, /splitTone|isRapidQuestion|heroChip|pill-red|Negation strikethrough/);
  assert.match(draw, /Sabbir warm scrim/);
  assert.match(draw, /Mohai cream glow/);
});

import { analyzeSamples } from '../src/auto/silence.ts';

function synth(parts, rate = 16000) {
  const total = parts.reduce((a, p) => a + p[0], 0);
  const out = new Float32Array(Math.round(total * rate));
  let at = 0;
  for (const [sec, amp] of parts) {
    const n = Math.round(sec * rate);
    for (let i = 0; i < n && at + i < out.length; i++) {
      out[at + i] = amp * Math.sin((2 * Math.PI * 220 * (at + i)) / rate);
    }
    at += n;
  }
  return out;
}

test('silence adaptive: noisy room pause cut hoy (fixed -40 te hoto na)', () => {
  // room noise RMS ~ -37dB, speech ~ -13dB, 2s pause majhe
  const a = analyzeSamples(synth([[3, 0.3], [2, 0.02], [3, 0.3]]), 16000, { mode: 'short' });
  assert.equal(a.adaptive, true);
  assert.ok(a.cuts.length >= 1, 'pause cut ache');
  assert.ok(a.removedDuration > 1.2, `removed ${a.removedDuration}`);
});

test('silence adaptive: quiet recording speech kata jay na', () => {
  // speech RMS ~ -45dB (fixed -40 threshold-e sob silence hoto)
  const a = analyzeSamples(synth([[3, 0.008], [2, 0.0002], [3, 0.008]]), 16000, { mode: 'short' });
  assert.equal(a.adaptive, true);
  assert.ok(a.outputDuration > 5.5, `output ${a.outputDuration}`);
  assert.ok(a.removedDuration > 1.2, `removed ${a.removedDuration}`);
});

test('silence blip: isolated click/bad-take island cut hoy', () => {
  const a = analyzeSamples(
    synth([[3, 0.3], [1.5, 0], [0.08, 0.3], [1.5, 0], [3, 0.3]]),
    16000, { mode: 'short' });
  const blipKept = a.segments.some((s) => s.start > 4 && s.end < 6.2 && s.duration < 0.3);
  assert.equal(blipKept, false, 'blip island thake nai');
  assert.ok(a.outputDuration < 7, `output ${a.outputDuration}`);
});

test('silence none mode: kichu kata jay na', () => {
  const a = analyzeSamples(synth([[2, 0.3], [2, 0], [2, 0.3]]), 16000, { mode: 'none' });
  assert.equal(a.cuts.length, 0);
  assert.ok(Math.abs(a.outputDuration - 6) < 0.05);
});
