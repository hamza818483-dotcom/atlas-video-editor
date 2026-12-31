/**
 * Sample readymade (user 2026-12-31): 1 minute sample video-r
 * proper prompt + JSON age thekei ready. Words sample video-r
 * asol kotha (source subtitle theke, timing shoho), scenes sei
 * kotha onujayi. Template choose korlei editor khulbe.
 */
export const SAMPLE_DURATION = 60;
export const SAMPLE_PARTS = 26; // splitParts(60) = 26 part
export const SAMPLE_TITLE = 'বিপদে কয়জন পাশে থাকে?';
export const SAMPLE_TOPIC = 'নিজের গতিতে আগাও';

/** [start second, spoken phrase] — sample video-r asol kotha. */
const PHRASES: [number, string][] = [
  [0.0, 'অনেক মানুষ অনেক কথা বলবে'],
  [1.2, 'কটু কথা বলবে ঠিক আছে'],
  [2.2, 'তোমার বিপদের সময় খুব কম মানুষই তোমার পাশে থাকবে'],
  [5.2, 'সো এগুলাকে বাধা হিসেবে না ধরে'],
  [6.6, 'তোমার মোটিভেশন তোমার নিজের মধ্যে রাখতে হবে'],
  [8.8, 'এবং তোমাকে আগায় যেতে হবে'],
  [10.6, 'এটাই আমার পক্ষ থেকে কথা'],
  [12.2, 'একদিনে বড় কিছু পসিবল হয় না'],
  [14.2, 'এটা মনে রাখবা ঠিক আছে'],
  [15.4, 'তুমি জাস্ট আমার একটা কথাই মনে রাখবা'],
  [17.2, 'যে ভাইয়া একদিনে হয় না কিন্তু একদিন হবে'],
  [19.6, 'ঠিক আছে সো আমরা যে দুই লাখ হইছি'],
  [21.4, 'নিশ্চিত আমি শুরু করছিলাম শূন্য মেম্বার থেকে'],
  [24.0, 'তাই না শূন্য থেকে শুরু করেই কিন্তু আমি এতদূর আসছি'],
  [26.8, 'সো তোমাকে বড় কিছু পাইতে চাইলে'],
  [29.2, 'হ্যাঁ বড় কিছু যদি সাকসেস পাইতে চাও'],
  [32.2, 'তাহলে তোমাকে ওই শূন্য থেকে'],
  [34.2, 'আস্তে আস্তে একটু একটু একটু করে'],
  [37.6, 'তোমাকে আগায় যেতে হবে ঠিক আছে'],
  [39.8, 'সো এবং আশেপাশে কে কী বলল দেখা যাবে না'],
  [42.4, 'তোমাকে তোমার নিজের গতিতে আগায় যেতে হবে'],
  [45.4, 'বুঝছ কিনা এটা হলো কথা'],
  [47.8, 'এবং তুলনা করা যাবে না কারো সাথে'],
  [50.0, 'কারো তুলনা করলে দেখবা যে জীবনে কষ্ট আসতেছে'],
  [51.8, 'তুমি নিজের মতো করে নিজের দক্ষতা দিয়ে'],
  [53.8, 'নিজের স্কিল দিয়ে আগায় যাও'],
  [55.6, 'দেখবা একদিন না একদিন তুমি সবার মাঝে'],
  [57.6, 'একটা মানে পাবাই তোমার দাম পাবাই ইনশাআল্লাহ'],
];

export interface SampleWord { n: number; word: string; part: number; start: number }
export const SAMPLE_WORDS: SampleWord[] = [];
const PHRASE_WORD_INDEX: number[] = [];
for (const [start, text] of PHRASES) {
  PHRASE_WORD_INDEX.push(SAMPLE_WORDS.length);
  const ws = text.split(' ');
  ws.forEach((word, i) => {
    const t = start + (i / Math.max(1, ws.length)) * 1.8;
    SAMPLE_WORDS.push({
      n: SAMPLE_WORDS.length, word, start: t,
      part: Math.min(SAMPLE_PARTS, Math.floor(t / (SAMPLE_DURATION / SAMPLE_PARTS)) + 1),
    });
  });
}
const at = (phrase: number) => (phrase === 0 ? 0 : `w${PHRASE_WORD_INDEX[phrase]}`);

/** Scene chain: phrase index diye start, lines = key kotha. */
function sampleScenes(templateId: string) {
  const isClass = templateId === 'class-shorts';
  const L = (t: string, k?: string) => (k ? { t, k } : { t });
  return [
    { type: 'full', at: at(0), lines: [L('অনেক মানুষ'), L('অনেক কথা বলবে', 'x')] },
    { type: 'full', at: at(2), lines: [L('বিপদের সময়'), L('খুব কম মানুষই', 'x'), L('পাশে থাকবে')] },
    { type: 'checks', at: at(3), rows: [{ t: 'বাধা হিসেবে ধরা', ok: false }, { t: 'মোটিভেশন নিজের মধ্যে', ok: true }],
      lines: [L('বাধা না', 'x'), L('মোটিভেশন')] },
    { type: 'full', at: at(5), lines: [L('আগায় যেতে হবে', 'x')] },
    { type: 'full', at: at(7), lines: [L('একদিনে বড় কিছু'), L('পসিবল হয় না', 'x')] },
    { type: 'full', at: at(10), lines: [L('একদিনে হয় না'), L('কিন্তু একদিন হবে', 'x')] },
    { type: 'counter', at: at(11), from: 0, to: 200000, suffix: '', lines: [L('দুই লাখ', 'x')] },
    { type: 'full', at: at(12), lines: [L('শূন্য মেম্বার থেকে'), L('শুরু করছিলাম', 'x')] },
    { type: 'chart', at: at(13), dir: 'up', lines: [L('এতদূর আসছি', 'x')] },
    { type: 'full', at: at(15), lines: [L('বড় কিছু'), L('সাকসেস পাইতে চাও', 'x')] },
    { type: 'steps', at: at(16), count: 3, lines: [L('শূন্য থেকে'), L('আস্তে আস্তে'), L('একটু একটু করে')] },
    { type: 'full', at: at(18), lines: [L('আগায় যেতে হবে', 'x')] },
    { type: 'full', at: at(20), lines: [L('নিজের গতিতে'), L('আগায় যেতে হবে', 'x')] },
    { type: 'checks', at: at(22), rows: [{ t: 'কারো সাথে তুলনা', ok: false }, { t: 'নিজের মতো করে', ok: true }],
      lines: [L('তুলনা করা যাবে না', 'x')] },
    { type: 'full', at: at(24), lines: [L('নিজের দক্ষতা দিয়ে'), L('নিজের স্কিল দিয়ে', 'x')] },
    { type: 'full', at: at(26), lines: isClass
      ? [L('একদিন না একদিন'), L('দাম পাবাই', 'x')]
      : [L('একদিন না একদিন'), L('তোমার দাম পাবাই', 'x'), L('ইনশাআল্লাহ')] },
  ];
}

/** Readymade sample JSON text — template onujayi sajano. */
export function sampleJsonText(templateId = 'normal'): string {
  return JSON.stringify({
    style: 'reel', lang: 'bn', title: SAMPLE_TITLE, topic: SAMPLE_TOPIC,
    words: SAMPLE_WORDS.map((w) => [w.n, w.word, w.part]),
    remove: [],
    scenes: sampleScenes(templateId),
  }, null, 1);
}
