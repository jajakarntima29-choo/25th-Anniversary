/* เครื่องยนต์ของเกม: โมเดล MediaPipe, สูตรคะแนน, การตัดพื้นหลัง และการ์ดรูปถ่าย
   ใช้ร่วมกันทั้งหน้าแขก (index.html) หน้าบูธ (booth.html) และหน้าผู้ดูแล (admin.html) */

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const say = (id, t) => { $(id).textContent = t; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const loadImg = async src => { const im = new Image(); im.src = src; await im.decode(); return im; };
const toJpeg = (canvas, q = .85) => canvas.toDataURL('image/jpeg', q);

/* ================= สูตรให้คะแนน: โครงหน้าคล้ายมีมแค่ไหน =================
   1. MediaPipe หาจุดบนใบหน้า 478 จุด  2. หมุนจุดให้หน้าตรง  3. วัดสัดส่วน 11 อย่างด้านล่าง
   4. เทียบว่าแต่ละสัดส่วนต่างจากค่าเฉลี่ยของคนทั่วไปไปทางเดียวกับมีมหรือไม่
   ไม่ใช้สีผิว ทรงผม หรือสีหน้า และพื้นหลังใส่ทีหลังจึงไม่มีผลต่อคะแนน
   แต่ละแถว: [รหัส, ชื่อไทย, น้ำหนัก, วิธีวัด] น้ำหนักสูง = เห็นชัดและวัดซ้ำได้นิ่ง */
const FEATURES = [
  ['tall',   'ความยาวของใบหน้า',          1.2, p => dist(p, 10, 152) / dist(p, 234, 454)],
  ['fore',   'ความกว้างของหน้าผาก',        0.4, p => dist(p, 54, 284) / dist(p, 234, 454)],
  ['jaw',    'แนวกราม',                 0.8, p => dist(p, 172, 397) / dist(p, 234, 454)],
  ['chin',   'รูปคาง',                   0.9, p => dist(p, 149, 378) / dist(p, 234, 454)],
  ['eyew',   'ขนาดดวงตา',              1.2, p => eyeWidth(p) / dist(p, 234, 454)],
  ['eyeo',   'ความกลมของดวงตา',        0.3, p => (dist(p, 159, 145) + dist(p, 386, 374)) / 2 / eyeWidth(p)],
  ['gap',    'ระยะห่างระหว่างดวงตา',      1.0, p => dist(p, 133, 362) / dist(p, 234, 454)],
  ['browey', 'ระยะระหว่างคิ้วกับตา',       1.0, p => (midY(p, 105, 66, 107, 334, 296, 336) - eyeY(p)) / dist(p, 10, 152)],
  ['eyey',   'ตำแหน่งดวงตาบนใบหน้า',    0.4, p => (p[10][1] - eyeY(p)) / dist(p, 10, 152)],
  ['nosew',  'ความกว้างของจมูก',        1.0, p => dist(p, 129, 358) / dist(p, 234, 454)],
  ['nosel',  'ความยาวของจมูก',         0.8, p => (eyeY(p) - p[2][1]) / dist(p, 10, 152)],
];
const dist = (p, a, b) => Math.hypot(p[a][0] - p[b][0], p[a][1] - p[b][1]), midY = (p, ...i) => i.reduce((s, k) => s + p[k][1], 0) / i.length;
const eyeWidth = p => (dist(p, 33, 133) + dist(p, 362, 263)) / 2, eyeY = p => midY(p, 33, 133, 362, 263);
/* ค่าเฉลี่ย ส่วนเบี่ยงเบน และความสัมพันธ์ของสัดส่วน (log) จากคนจริง ชาย 118 คน หญิง 109 คน
   คำนวณจากฐานข้อมูลวิจัย MUCT ด้วยสูตรเดียวกันนี้ เก็บเฉพาะตัวเลขสรุป ไม่มีรูปหรือข้อมูลรายบุคคล */
const POP = {
  m:{mean:[0.1658,-0.1619,-0.2097,-0.7615,-1.6525,-1.2128,-1.4015,-2.0111,-1.1844,-1.193,-1.3366],
     sd:[0.0415,0.0277,0.0195,0.0365,0.0478,0.1409,0.072,0.1046,0.0506,0.0664,0.0392],
     corr:[[1.0,0.44,-0.44,-0.18,0.52,0.43,0.24,0.27,0.3,0.24,0.08],[0.44,1.0,-0.44,-0.09,0.52,0.05,0.55,0.5,0.45,0.51,-0.27],[-0.44,-0.44,1.0,0.62,-0.39,-0.31,-0.11,-0.21,-0.47,-0.06,0.09],[-0.18,-0.09,0.62,1.0,-0.05,-0.33,0.2,-0.01,-0.78,0.25,-0.08],[0.52,0.52,-0.39,-0.05,1.0,0.41,0.22,0.48,0.31,0.39,-0.27],[0.43,0.05,-0.31,-0.33,0.41,1.0,-0.15,0.03,0.31,-0.15,0.09],[0.24,0.55,-0.11,0.2,0.22,-0.15,1.0,0.43,0.04,0.71,-0.12],[0.27,0.5,-0.21,-0.01,0.48,0.03,0.43,1.0,0.31,0.47,-0.22],[0.3,0.45,-0.47,-0.78,0.31,0.31,0.04,0.31,1.0,0.08,-0.16],[0.24,0.51,-0.06,0.25,0.39,-0.15,0.71,0.47,0.08,1.0,-0.32],[0.08,-0.27,0.09,-0.08,-0.27,0.09,-0.12,-0.22,-0.16,-0.32,1.0]]},
  f:{mean:[0.1631,-0.1732,-0.2242,-0.7866,-1.6247,-1.1546,-1.3789,-1.9225,-1.1761,-1.198,-1.3107],
     sd:[0.0383,0.0288,0.0245,0.0411,0.0518,0.1579,0.0633,0.1078,0.0561,0.0645,0.0379],
     corr:[[1.0,0.29,-0.19,-0.1,0.55,0.53,0.05,0.39,0.24,0.18,-0.05],[0.29,1.0,-0.54,-0.31,0.33,0.04,0.35,0.44,0.51,0.45,-0.36],[-0.19,-0.54,1.0,0.75,-0.1,-0.11,-0.08,-0.28,-0.51,-0.09,0.24],[-0.1,-0.31,0.75,1.0,0.04,-0.21,0.09,-0.33,-0.79,0.08,0.07],[0.55,0.33,-0.1,0.04,1.0,0.45,0.06,0.22,0.14,0.17,-0.15],[0.53,0.04,-0.11,-0.21,0.45,1.0,-0.19,0.21,0.22,-0.15,0.03],[0.05,0.35,-0.08,0.09,0.06,-0.19,1.0,0.3,0.13,0.57,-0.2],[0.39,0.44,-0.28,-0.33,0.22,0.21,0.3,1.0,0.53,0.36,-0.29],[0.24,0.51,-0.51,-0.79,0.14,0.22,0.13,0.53,1.0,0.11,-0.31],[0.18,0.45,-0.09,0.08,0.17,-0.15,0.57,0.36,0.11,1.0,-0.24],[-0.05,-0.36,0.24,0.07,-0.15,0.03,-0.2,-0.29,-0.31,-0.24,1.0]]},
};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// ผลจากโมเดล -> มุมศีรษะ สีหน้า และสัดส่วนใบหน้า; w, h = ขนาดภาพที่ส่งให้โมเดล
function readFace(res, i, w, h) {
  const b = {}; for (const c of res.faceBlendshapes[i].categories) b[c.categoryName] = c.score;
  const m = res.facialTransformationMatrixes[i].data, deg = 180 / Math.PI, col = [0, 4, 8].map(k => { const n = Math.hypot(m[k], m[k + 1], m[k + 2]); return [m[k] / n, m[k + 1] / n, m[k + 2] / n]; });
  const p = res.faceLandmarks[i].map(q => { const v = [q.x * w, -q.y * h, -q.z * w]; return col.map(c => c[0] * v[0] + c[1] * v[1] + c[2] * v[2]); }); // หมุนกลับให้หน้าตรง
  const shape = {}; for (const [k, , , fn] of FEATURES) shape[k] = Math.log(Math.max(.001, fn(p)));
  return {shape, yaw:Math.atan2(m[8], m[10]) * deg, pitch:Math.asin(clamp(-m[9], -1, 1)) * deg, roll:Math.atan2(m[1], m[5]) * deg,
    smile:(b.mouthSmileLeft + b.mouthSmileRight) / 2, jaw:b.jawOpen, brow:b.browInnerUp, blink:Math.max(b.eyeBlinkLeft, b.eyeBlinkRight)};
}
const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length >> 1; return s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2; };
const medianShape = list => Object.fromEntries(FEATURES.map(([k]) => [k, median(list.map(s => s[k]))]));

/* เป้าหมายของมีม: การ์ตูนมีสัดส่วนเกินคนจริงมาก จึงย่อส่วนที่เกินให้ไม่เกิน 2 ส่วนเบี่ยงเบน (tanh)
   คนที่ "ต่างจากค่าเฉลี่ยไปทางเดียวกับมีม" จึงได้คะแนนสูง แทนที่ทุกคนจะต่ำเท่ากันหมด */
const target = (g, meme) => FEATURES.map(([k], i) => 2 * Math.tanh((meme[k] - POP[g].mean[i]) / POP[g].sd[i] / 2));
const WEIGHT = (() => { const t = FEATURES.reduce((s, f) => s + f[2], 0); return FEATURES.map(f => f[2] / t); })();
function compare(g, meme, shape) { // คืน {sim 0 ถึง 1, like: ส่วนที่คล้ายที่สุด 2 อย่าง}
  const t = target(g, meme), w = WEIGHT, R = POP[g].corr, z = FEATURES.map(([k], i) => clamp((shape[k] - POP[g].mean[i]) / POP[g].sd[i], -3, 3));
  const far = z.reduce((s, x, i) => s + w[i] * (x - t[i]) ** 2, 0), mean = w.reduce((s, x, i) => s + x * (1 + t[i] ** 2), 0);
  let v = 0; w.forEach((a, i) => w.forEach((b, j) => { v += 2 * a * b * R[i][j] ** 2 + 4 * a * t[i] * R[i][j] * b * t[j]; })); // ความแปรปรวนของระยะห่างในคนทั่วไป
  const like = FEATURES.map((f, i) => [f[1], w[i] * (t[i] ** 2 - (z[i] - t[i]) ** 2)]).sort((a, b) => b[1] - a[1]).filter(x => x[1] > 0).slice(0, 2).map(x => x[0]);
  return {sim:clamp((60 + 12 * (mean - far) / Math.sqrt(v)) / 100, .2, .999), like};
}
const points = sim => 100 * clamp(+sim || 0); // 60 = คล้ายมีมเท่าคนทั่วไป ทุก 12 คะแนน = หนึ่งส่วนเบี่ยงเบน

/* ================= มีมของแต่ละสาย ================= */
// มีมจากหน้าผู้ดูแล = {name, img, f} ถ้ายังไม่ได้ตั้งจะใช้ค่าใน memes.js
const presetMeme = g => ({...MEMES[g], f:{...MEMES[g].f}});
function readMeme(g, m) {
  if (!m || typeof m.img !== 'string' || !m.img.startsWith('data:image/jpeg;base64,') || !m.f) return presetMeme(g);
  const f = {}; for (const [k] of FEATURES) { if (!Number.isFinite(m.f[k])) return presetMeme(g); f[k] = m.f[k]; }
  return {name:String(m.name || 'มีม').slice(0, 40), img:m.img, f};
}
function paintMeme(box, m) {
  box.replaceChildren(el('img', {src:m.img, alt:m.name}));
}

/* ================= โหลดโมเดล ================= */
const MEM = {}, realFetch = window.fetch.bind(window);
window.fetch = (u, o) => { // ส่งโมเดลจากหน่วยความจำ และปิดการส่งสถิติของไลบรารีไป Google
  const s = String(u?.url || u);
  if (MEM[s]) return Promise.resolve(new Response(MEM[s], {headers:{'Content-Type':'application/wasm'}}));
  if (s.startsWith('https://odml.pa.googleapis.com/')) return Promise.resolve(new Response(''));
  return realFetch(u, o);
};
const addScript = src => new Promise((ok, no) => document.head.append(el('script', {src, onload:ok, onerror:() => no(new Error('load ' + src))})));
async function unpack(name) {
  const bin = atob(MODELS[name]), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i); MODELS[name] = '';
  return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
const Model = {
  // core = ไลบรารีและโมเดลตัดพื้นหลัง, load = เพิ่มโมเดลใบหน้า มือถือแขกไม่ต้องโหลดทั้งสองส่วน
  core() { return this.coreP ||= this.start().catch(e => { this.coreP = null; throw e; }); },
  load() { return this.faceP ||= this.core().then(async () => { await addScript('vendor/model-face.js'); this.faceData = await unpack('face'); this.face = await this.makeFace('VIDEO', .5, 2); }).catch(e => { this.faceP = null; throw e; }); },
  async start() {
    for (const f of ['mediapipe', 'wasm-loader', 'model-core']) await addScript(`vendor/${f}.js`);
    this.factory = window.ModuleFactory; MEM['mem:vision.wasm'] = await unpack('wasm');
  },
  make(type, opt) { window.ModuleFactory = this.factory; return MP[type].createFromOptions({wasmLoaderPath:'', wasmBinaryPath:'mem:vision.wasm'}, opt); },
  makeFace(runningMode, c, numFaces) { return this.make('FaceLandmarker', {baseOptions:{modelAssetBuffer:this.faceData, delegate:'CPU'}, runningMode, numFaces, outputFaceBlendshapes:true, outputFacialTransformationMatrixes:true, minFaceDetectionConfidence:c, minFacePresenceConfidence:c, minTrackingConfidence:c}); },
  still() { return this.stillP ||= this.makeFace('IMAGE', .25, 1); },
  seg() { return this.segP ||= this.core().then(() => unpack('seg')).then(m => this.make('ImageSegmenter', {baseOptions:{modelAssetBuffer:m, delegate:'CPU'}, runningMode:'IMAGE', outputConfidenceMasks:true, outputCategoryMask:false})); },
};

/* ================= กล้อง ================= */
const Cam = {
  stream:null, raw:null, onFrame:null, small:document.createElement('canvas'),
  async open(video, facing = 'user', deviceId = '') {
    this.close(); this.facing = facing; this.video = video;
    this.stream = await navigator.mediaDevices.getUserMedia({audio:false, video:{...(deviceId ? {deviceId:{exact:deviceId}} : {facingMode:facing}), width:{ideal:1280}, height:{ideal:720}}});
    video.srcObject = this.stream; await video.play(); this.raw = null; this.on = true; requestAnimationFrame(() => this.tick());
  },
  close() { this.on = false; this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; if (this.video) this.video.srcObject = null; },
  tick() {
    if (!this.on) return; requestAnimationFrame(() => this.tick());
    const v = this.video; if (!this.onFrame) return; if (v.readyState < 2 || v.currentTime === this.last) { this.onFrame?.(this.raw, false); return; }
    this.last = v.currentTime; const s = this.small; if (s.width !== 480) { s.width = 480; s.height = 640; } // โมเดลเห็นเฉพาะกรอบ 3:4 กลางภาพ คนข้างๆ จึงไม่รบกวน
    cover(s.getContext('2d'), v, 480, 640);
    const res = Model.face.detectForVideo(s, performance.now()); let best = -1, size = 0;
    res.faceLandmarks.forEach((l, i) => { const d = Math.abs(l[454].x - l[234].x) + Math.abs(l[10].y - l[152].y); if (d > size) { size = d; best = i; } });
    this.crowd = res.faceLandmarks.some((l, i) => i !== best && Math.abs(l[454].x - l[234].x) + Math.abs(l[10].y - l[152].y) > size * .5); // มีคนอื่นหน้าใหญ่ใกล้เคียงกันในภาพ
    if (best >= 0) { const l = res.faceLandmarks[best]; this.faceY = (l[10].y + l[152].y) / 2; this.faceX = (l[234].x + l[454].x) / 2; this.faceH = Math.hypot((l[10].x - l[152].x) * .75, l[10].y - l[152].y); }
    this.raw = best < 0 ? null : readFace(res, best, 480, 640);
    this.onFrame?.(this.raw, true);
  },
  position() { // คำแนะนำให้ทุกคนยืนระยะเดียวกัน คืนค่าว่างเมื่อพร้อม
    if (!this.raw) return 'ให้ใบหน้าอยู่ในกรอบวงรี'; if (this.crowd) return 'รอบคิดคะแนนต้องอยู่คนเดียวในภาพ';
    if (this.faceH < .4) return 'ขยับเข้ามาใกล้อีกนิด'; if (this.faceH > .58) return 'ถอยออกไปอีกนิด';
    if (Math.abs(this.faceX - .5) > .1 || Math.abs(this.faceY - .47) > .1) return 'ให้ใบหน้าอยู่กลางวงรี'; const r = this.raw; if (Math.abs(r.yaw) > 10 || Math.abs(r.roll) > 8 || Math.abs(r.pitch) > 18) return 'หันหน้าตรงมาที่กล้อง'; return '';
  },
  expression() { // ยิ้มหรืออ้าปากทำให้สัดส่วนเพี้ยน จึงวัดตอนหน้าปกติ
    const r = this.raw; return r.jaw > .12 ? 'ปิดปากก่อน' : r.smile > .3 ? 'ยังไม่ต้องยิ้ม ทำหน้าปกติ' : r.brow > .6 ? 'ผ่อนคลายคิ้ว ทำหน้าปกติ' : '';
  },
  shot(c = document.createElement('canvas')) { // ภาพดิบ 3:4 ไม่กลับซ้ายขวา
    if (c.width !== 720) { c.width = 720; c.height = 960; } cover(c.getContext('2d'), this.video, 720, 960); c.focusY = this.faceY; return c;
  },
};
// วาดภาพเต็มกรอบ โดยให้จุด fy (0 บน ถึง 1 ล่าง) อยู่กลางกรอบเท่าที่ทำได้ ใช้ให้หน้าไม่ถูกตัด
const cover = (g, im, w, h, x = 0, y = 0, fy = .5) => { const iw = im.videoWidth || im.naturalWidth || im.width, ih = im.videoHeight || im.naturalHeight || im.height, k = Math.max(w / iw, h / ih); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.drawImage(im, x + (w - iw * k) / 2, y + Math.min(0, Math.max(h - ih * k, h / 2 - fy * ih * k)), iw * k, ih * k); g.restore(); };
function camError(e) {
  return e.name === 'NotFoundError' ? 'ไม่พบกล้องในเครื่องนี้' : e.name === 'NotReadableError' ? 'กล้องถูกแอปอื่นใช้อยู่ ปิดแอปนั้นแล้วลองใหม่' : 'เปิดกล้องไม่ได้ กรุณากดอนุญาตกล้อง ถ้าเปิดจากในแอปแชต ให้เปิดลิงก์นี้ใน Chrome หรือ Safari แทน';
}

/* ================= หนึ่งรอบการเล่น ================= */
let ac; const beep = (hz, s = .12) => { try { ac ||= new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(.12, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + s); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + s); } catch {} };
// ui = {big(ข้อความ, ตัวเลข), hint(ข้อความ)}
function measure(ui, g, meme) { // วัดโครงหน้าขณะยืนหน้าตรง คืน {sim, avg, like, pic} หรือ {error}
  return new Promise(resolve => {
    const t0 = performance.now(), shapes = [], sims = []; let since = 0, heldFrom = 0, bestEye = 9; const pic = document.createElement('canvas');
    const done = r => { Cam.onFrame = null; ui.big('', null); ui.hint(''); resolve(r); };
    Cam.cancel = () => done({error:'ยกเลิกแล้ว'});
    Cam.onFrame = (raw, fresh) => {
      const now = performance.now(), where = Cam.position(), face = where ? '' : Cam.expression(); if (!since || where) since = now;
      const relax = now - since > 6000 && raw && raw.jaw < .3 && raw.smile < .75; // บางคนหน้าปกติก็ดูเหมือนยิ้ม ถ้ารอนานให้ผ่าน
      if (where || (face && !relax)) { heldFrom = 0; shapes.length = sims.length = 0; bestEye = 9; ui.big('', null); ui.hint(where || face); if (now - t0 > 30000) done({error:'วัดไม่สำเร็จ ลองจัดแสงและตำแหน่งใหม่'}); return; }
      heldFrom ||= now; const held = (now - heldFrom) / 1000; ui.hint('ดีมาก มองกล้อง อยู่นิ่งๆ'); ui.big('', Math.max(1, Math.ceil(CONFIG.HOLD_SECONDS - held)));
      if (fresh && held > .4 && raw.blink < .5) { shapes.push(raw.shape); sims.push(compare(g, meme, raw.shape).sim); if (raw.blink < bestEye) { bestEye = raw.blink; Cam.shot(pic); } } // ข้ามเฟรมที่กะพริบตา
      if (held > CONFIG.HOLD_SECONDS && shapes.length >= 6) { beep(1200, .3); done({...compare(g, meme, medianShape(shapes)), avg:sims.reduce((a, b) => a + b, 0) / sims.length, pic}); } // ค่ากลางของทุกเฟรม ไม่ใช่เฟรมที่ดีที่สุด
    };
  });
}
async function faceFromImage(im) { // อ่านโครงหน้าจากรูปมีม หลายขนาดและมุมแล้วใช้ค่ากลาง คืน {f, dots} หรือ null
  const lm = await Model.still(), k = Math.min(1, 640 / Math.max(im.width, im.height)), w = im.width * k, h = im.height * k, shapes = []; let dots = null;
  for (const [pad, rot] of [[1, 0], [1.2, 0], [1.5, 0], [1.5, 8], [1.5, -8], [2.2, 0]]) {
    const c = el('canvas', {width:w * pad, height:h * pad}), g = c.getContext('2d'); g.fillStyle = '#888'; g.fillRect(0, 0, c.width, c.height); g.translate(c.width / 2, c.height / 2); g.rotate(rot * Math.PI / 180); g.drawImage(im, -w / 2, -h / 2, w, h);
    const r = lm.detect(c); if (!r.faceLandmarks.length) continue; shapes.push(readFace(r, 0, c.width, c.height).shape); if (!rot) dots ||= r.faceLandmarks[0].map(q => [(q.x - .5) * pad + .5, (q.y - .5) * pad + .5]);
  }
  return shapes.length ? {f:medianShape(shapes), dots} : null;
}

/* ================= พื้นหลัง 5 แบบ =================
   เปลี่ยนเป็นรูปของงานได้: ใส่ img:'data:image/...' แทน draw หรือแก้ฟังก์ชันวาด */
const MAROON = '#680000', GOLD = '#e0b038', CREAM = '#fff8e6', INK = '#120404';
const rnd = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
const gear = (g, x, y, r, teeth, color, hole) => { g.fillStyle = color; g.beginPath(); for (let i = 0; i < teeth * 4; i++) { const a = (i + .5) * Math.PI / teeth / 2, R = i % 4 < 2 ? r : r * .8; g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R); } g.closePath(); g.moveTo(x + r * hole, y); g.arc(x, y, r * hole, 0, 7, true); g.fill('evenodd'); };
const BACKGROUNDS = [ // 'none' (ฉากจริง) มีให้เลือกเพิ่มเสมอ
  {id:'sun', name:'รัศมีทอง', draw(g, w, h) { g.fillStyle = MAROON; g.fillRect(0, 0, w, h); g.fillStyle = GOLD; const x = w / 2, y = h * .46; for (let i = 0; i < 32; i++) { const a = i * Math.PI / 16, r0 = w * .4, r1 = h * (i % 2 ? .95 : .72); g.beginPath(); for (const [r, d] of [[r0, -.035], [r1, -.055], [r1, .055], [r0, .035]]) g.lineTo(x + Math.cos(a + d) * r, y + Math.sin(a + d) * r); g.fill(); } }},
  {id:'gear', name:'ฟันเฟือง', draw(g, w, h) { g.fillStyle = GOLD; g.fillRect(0, 0, w, h); gear(g, w * .06, h * .14, w * .36, 14, MAROON, .5); gear(g, w * .95, h * .36, w * .42, 16, MAROON, .52); gear(g, w * .1, h * .66, w * .3, 12, CREAM, .5); gear(g, w * .62, h * .03, w * .19, 10, CREAM, .45); gear(g, w * .92, h * .86, w * .27, 12, CREAM, .5); }},
  {id:'atom', name:'อะตอม', draw(g, w, h) { g.fillStyle = CREAM; g.fillRect(0, 0, w, h); const r = rnd(9), s = w / 3.2; for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) { const x = (i + (j % 2 ? 0 : .5)) * s, y = (j + .35) * s * .95, a0 = r() * 3; g.lineWidth = w / 170; g.strokeStyle = (i + j) % 2 ? MAROON : '#c8951c'; for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(x, y, s * .4, s * .15, a0 + k * Math.PI / 3, 0, 7); g.stroke(); } g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(x, y, s * .055, 0, 7); g.fill(); } }},
  {id:'party', name:'ปาร์ตี้ 25 ปี', draw(g, w, h) { const r = rnd(25); g.fillStyle = MAROON; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `600 ${w * .46}px Mitr,sans-serif`; g.fillStyle = GOLD; g.fillText('2', w * .15, h * .4); g.fillText('5', w * .85, h * .4); for (let i = 0; i < 150; i++) { g.save(); g.translate(r() * w, r() * h); g.rotate(r() * 6.3); g.fillStyle = [GOLD, CREAM, '#b3261e', '#f3d889'][i % 4]; g.fillRect(-w / 70, -w / 160, w / 35, w / 80); g.restore(); } for (let i = 0; i < 12; i++) { g.fillStyle = [GOLD, CREAM, '#b3261e'][i % 3]; g.beginPath(); g.moveTo(i * w / 12, 0); g.lineTo((i + 1) * w / 12, 0); g.lineTo((i + .5) * w / 12, w * .1); g.fill(); } }},
  {id:'pulse', name:'คลื่นหัวใจ', draw(g, w, h) { g.fillStyle = INK; g.fillRect(0, 0, w, h); g.strokeStyle = '#e0b03826'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= 18; i++) { g.moveTo(i * w / 18, 0); g.lineTo(i * w / 18, h); } for (let y = 0; y < h; y += w / 18) { g.moveTo(0, y); g.lineTo(w, y); } g.stroke(); g.lineJoin = 'round'; [[.14, GOLD], [.4, '#c22a20'], [.66, GOLD], [.92, '#c22a20']].forEach(([y, c], n) => { g.strokeStyle = c; g.lineWidth = w / 75; g.beginPath(); g.moveTo(-w, y * h); for (let i = -1; i < 4; i++) { const x = (i + n * .37 % 1) * w * .5; for (const [dx, dy] of [[.12, 0], [.16, -.02], [.2, 0], [.23, .03], [.27, -.13], [.31, .07], [.34, 0], [.42, -.03], [.48, 0]]) g.lineTo(x + dx * w * .8, (y + dy) * h); } g.lineTo(w * 2, y * h); g.stroke(); }); }},
];
const bgDone = {};
async function background(id, w, h) {
  const key = `${id} ${w}x${h}`; if (bgDone[key]) return bgDone[key];
  const b = BACKGROUNDS.find(b => b.id === id), c = el('canvas', {width:w, height:h}), g = c.getContext('2d');
  if (b.img) cover(g, await loadImg(b.img), w, h); else { await fonts(); b.draw(g, w, h); }
  return bgDone[key] = c;
}
const fonts = () => Promise.all(['600', '400'].map(w => document.fonts.load(w + ' 40px Mitr', 'กa2'))).catch(() => {});
async function cutOut(photo) { // ตัดคนออกจากฉากจริง ทำครั้งเดียวต่อรูป แล้วเปลี่ยนพื้นหลังได้ทันที
  const seg = await Model.seg(), res = seg.segment(photo), m = res.confidenceMasks[0], a = m.getAsFloat32Array(), mask = el('canvas', {width:m.width, height:m.height}), g = mask.getContext('2d'), d = g.createImageData(m.width, m.height);
  for (let i = 0; i < a.length; i++) d.data[i * 4 + 3] = clamp((a[i] - .35) / .4) * 255; g.putImageData(d, 0, 0); res.close?.();
  const c = el('canvas', {width:photo.width, height:photo.height}), q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(mask, 0, 0, c.width, c.height); q.globalCompositeOperation = 'source-in'; q.drawImage(photo, 0, 0); return c;
}

/* ================= แถบรูป 2x6 นิ้ว (600x1800 ที่ 300 dpi) =================
   1 ถึง 4 รูป รูปแรกคือรูปเล่นเกมเสมอ เว้นขอบ 40 px เผื่อแนวตัด */
const LAYOUT = {1:[740], 2:[560, 560], 3:[460, 370, 370], 4:[420, 284, 284, 284]};
async function makeStrip({shots, name, gen, code, sim, meme}) { // shots = [{photo, man, bg}]
  await fonts(); const c = el('canvas', {width:600, height:1800}), g = c.getContext('2d'); g.fillStyle = MAROON; g.fillRect(0, 0, 600, 1800); g.lineWidth = 8; g.strokeStyle = GOLD; g.textBaseline = 'middle';
  let y = 40; const hs = LAYOUT[shots.length];
  for (const [i, p] of shots.entries()) {
    const h = hs[i], fy = p.photo.focusY || .5;
    if (p.bg !== 'none' && p.man) { g.drawImage(await background(p.bg, 520, h), 40, y); cover(g, p.man, 520, h, 40, y, fy); } else cover(g, p.photo, 520, h, 40, y, fy);
    g.strokeRect(40, y, 520, h); y += h + 14;
  }
  y += 14; const s = Math.min(1.5, (1760 - y) / 380), room = 1760 - y - 380 * s, fit = (t, x, yy, max, size, weight, color, align = 'center') => { g.fillStyle = color; g.textAlign = align; do g.font = `${weight} ${size}px Mitr,"Leelawadee UI",Thonburi,sans-serif`; while (g.measureText(t).width > max && (size -= 2) > 16); g.fillText(t, x, yy); };
  const mc = await loadImg(meme.img), a = 160 * s, k = Math.min(a / mc.width, a / mc.height), mid = (40 + a + 20 + 560) / 2, rw = 520 - a - 20;
  g.fillStyle = '#fff'; g.fillRect(40, y, a, a); g.drawImage(mc, 40 + (a - mc.width * k) / 2, y + (a - mc.height * k) / 2, mc.width * k, mc.height * k); g.strokeRect(40, y, a, a);
  fit('เหมือนมีม', mid, y + 20 * s, rw, 28 * s, 400, '#fff'); fit(points(sim).toFixed(1), mid, y + 82 * s, rw, 88 * s, 600, GOLD); fit('คะแนน', mid, y + 142 * s, rw, 28 * s, 400, '#fff');
  fit(name, 300, y + 204 * s, 510, 50 * s, 600, '#fff'); fit(`BME รุ่น ${gen}`, 300, y + 250 * s, 510, 30 * s, 400, '#fff');
  const logo = await loadImg(LOGO), logoAt = (x, yy, r) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, yy, r, 0, 7); g.fill(); g.drawImage(logo, x - r * .7, yy - r * .7, r * 1.4, r * 1.4); };
  if (room > 200) logoAt(300, y + 280 * s + room / 2, Math.min(150, room / 2 - 15)); else logoAt(94, 1706, 50);
  const x0 = room > 200 ? 40 : 160; fit(CONFIG.EVENT, (x0 + 560) / 2, 1672, 560 - x0, 34, 600, GOLD); fit('รหัสรับรูป ' + code, (x0 + 560) / 2, 1728, 560 - x0, 44, 600, '#fff');
  return c;
}
const stripSheet = (a, b) => { // กระดาษ 4x6 หนึ่งแผ่น สองคน มีขีดตัดบางๆ บนและล่างของแนวกลาง
  const c = el('canvas', {width:1200, height:1800}), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1200, 1800); g.drawImage(a, 0, 0, 600, 1800); if (b) g.drawImage(b, 600, 0, 600, 1800);
  for (const y of [0, 1776]) { g.fillStyle = '#fff'; g.fillRect(599, y, 2, 24); } return c;
};

/* ================= ส่วนที่หลายหน้าใช้ร่วมกัน ================= */
async function bgThumb(id, photo, w = 90, h = 90) { // photo ใช้เป็นภาพตัวอย่างของ "ฉากจริง"
  const c = el('canvas', {width:w, height:h}), g = c.getContext('2d'); if (id !== 'none') g.drawImage(await background(id, 360, 360 * h / w), 0, 0, w, h); else if (photo) cover(g, photo, w, h, 0, 0, photo.focusY); else { g.fillStyle = '#cbb9a4'; g.fillRect(0, 0, w, h); g.fillStyle = '#a08b75'; g.fillRect(0, h * .75, w, h * .25); } return c;
}
async function bgChips(box, cur, pick, photo) { // ปุ่มเลือกพื้นหลัง
  box.replaceChildren(...await Promise.all([...BACKGROUNDS, {id:'none', name:'ฉากจริง'}].map(async b => { const x = el('button', {type:'button', onclick:() => pick(b.id)}, await bgThumb(b.id, photo), el('span', {textContent:b.name})); x.setAttribute('aria-pressed', b.id === cur); return x; })));
}
async function bgSlots(box, bgs, slot, pick, photos = []) { // ช่องของแต่ละรูปในแถบ พร้อมเงาคนให้เห็นว่ารูปไหนเดี่ยวหรือหมู่
  box.replaceChildren(...await Promise.all(bgs.map(async (id, i) => {
    const p = photos[i], c = p ? el('canvas', {width:180, height:160}) : await bgThumb(id, null, 180, 160), g = c.getContext('2d'); if (p) cover(g, p, 180, 160, 0, 0, p.focusY);
    else for (const [x, k] of i ? [[45, .75], [135, .75], [90, 1]] : [[90, 1.15]]) { g.fillStyle = '#fff'; g.strokeStyle = '#120404'; g.lineWidth = 4; g.beginPath(); g.ellipse(x, 160, 42 * k, 52 * k, 0, Math.PI, 0); g.fill(); g.stroke(); g.beginPath(); g.arc(x, 160 - 76 * k, 25 * k, 0, 7); g.fill(); g.stroke(); }
    const b = el('button', {type:'button', onclick:() => pick(i)}, c, i ? `รูปที่ ${i + 1}` : 'รูปคิดคะแนน'); b.setAttribute('aria-pressed', i === slot); return b; })));
}
async function saveFile(blob, filename) {
  if (window.claude?.use) return (await claude.use('downloads')).save({filename, data:blob});
  const file = new File([blob], filename, {type:blob.type}); if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({files:[file]})) return navigator.share({files:[file]});
  el('a', {href:URL.createObjectURL(blob), download:filename}).click();
}
const qrSvg = url => { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({cellSize:8, margin:16, scalable:true}); }; // ต้องโหลด vendor/qrcode.js ก่อน

/* ================= ติดต่อระบบกลาง (Google Apps Script) =================
   ถ้า CONFIG.API ว่าง จะเป็นโหมดทดลอง เก็บข้อมูลในเบราว์เซอร์เครื่องนี้เท่านั้น */
class Refused extends Error {}
const DEMO = !CONFIG.API;
async function api(msg, tries = 6) {
  if (DEMO) return demoApi(msg);
  msg = {...msg, nonce:msg.nonce || crypto.randomUUID()}; // กันบันทึกซ้ำเมื่อส่งใหม่
  for (let i = 0; ; i++) {
    try { // Content-Type แบบ text/plain เพื่อให้ Apps Script รับได้โดยไม่ติด CORS
      const r = await realFetch(CONFIG.API, {method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body:JSON.stringify(msg), signal:AbortSignal.timeout(40000)}), j = await r.json();
      if (j.ok) return j; if (!j.retry) throw new Refused(j.error || 'ระบบไม่รับข้อมูล');
    } catch (e) { if (e instanceof Refused || i + 1 >= tries) throw e; }
    await sleep(Math.min(20000, 1000 * 2 ** i) * (.5 + Math.random())); // เว้นระยะแบบสุ่ม เผื่อคนส่งพร้อมกันมาก
  }
}
const demoDb = { // IndexedDB ของโหมดทดลอง
  run(mode, fn) { return this.p ||= new Promise((ok, no) => { const q = indexedDB.open('bme-demo', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }), this.p.then(d => new Promise((ok, no) => { const t = d.transaction('f', mode), q = fn(t.objectStore('f')); t.oncomplete = () => ok(q.result); t.onerror = () => no(t.error); })); },
  get(k) { return this.run('readonly', s => s.get(k)); }, set(k, v) { return this.run('readwrite', s => s.put(v, k)); },
};
async function demoApi(m) { // ทำงานเหมือน server/Code.gs แต่ไม่มี LINE และไม่ตรวจรหัส
  const d = await demoDb.get('db3') || {regs:[], scores:[], strips:[], memes:{}, open:true}, t = Date.now(), reg = d.regs.find(r => m.id ? r.id === m.id : +r.code === +m.code), strip = reg && d.strips.find(s => s.id === reg.id);
  const put = async r => { await demoDb.set('db3', d); return {ok:true, ...r}; }, top = id => d.scores.filter(s => s.id === id && s.round !== 'final').sort((a, b) => b.sim - a.sim)[0], pic = f => demoDb.get('jpg-' + f);
  if (m.a === 'config') return {ok:true, open:d.open, memes:d.memes};
  if (m.a === 'list') return {ok:true, open:d.open, regs:d.regs, scores:d.scores, strips:d.strips, folder:'', keys:{station:'demo'}, line:false};
  if (m.a === 'photo') return {ok:true, jpg:await pic(m.file)};
  if (m.a === 'open') { d.open = m.open; return put(); }
  if (m.a === 'meme') { d.memes[m.g] = m.meme; return put(); }
  if (m.a === 'state') { let n = 0; for (const s of d.strips) if (m.ids.includes(s.id)) { s.state = m.state; n++; } return put({n, pushed:0, failed:0, noLine:n}); }
  if (m.a === 'station') return {ok:true};
  if (m.a === 'reg') { if (!d.open) throw new Refused('ปิดรับลงทะเบียนแล้ว'); if (reg) return {ok:true, code:reg.code, pin:reg.pin}; const r = {id:m.id, t, ...m.form, code:String(d.regs.length + 1).padStart(3, '0'), pin:'DEMO'}; d.regs.push(r); return put({code:r.code, pin:r.pin}); }
  if (!reg) throw new Refused('ไม่พบรหัสนี้');
  if (m.a === 'pref') { reg.bgs = m.bgs; return put(); }
  if (m.a === 'who') return {ok:true, id:reg.id, code:reg.code, nick:reg.nick, gen:reg.gen, g:reg.g, tries:d.scores.filter(s => s.id === reg.id && (s.round || '') === (m.round || '')).length, bgs:reg.bgs || [], sim:top(reg.id)?.sim ?? null, strip:strip?.state || ''};
  if (m.a === 'me') { const s = top(reg.id), state = strip ? strip.state : s ? 'scored' : 'none'; return {ok:true, code:reg.code, pin:reg.pin, state, nick:reg.nick, gen:reg.gen, g:reg.g, bgs:reg.bgs || [], line:false, jpg:m.pic && strip ? await pic(strip.file) : ''}; }
  if (m.a === 'score') { const file = 's' + t; await demoDb.set('jpg-' + file, m.jpg); d.scores.push({id:reg.id, t, n:m.n, sim:m.sim, avg:m.avg, file, round:m.round || '', station:m.station}); return put(); }
  if (m.a === 'strip') { if (strip && strip.state !== 'wait') throw new Refused('รูปนี้ส่งพิมพ์แล้ว'); const file = 'p' + t; await demoDb.set('jpg-' + file, m.jpg); if (strip) strip.file = file; else d.strips.push({id:reg.id, code:reg.code, t, file, state:'wait'}); return put(); }
  throw new Refused('ไม่รู้จักคำสั่ง');
}
