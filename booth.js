/* หน้าบูธ: ทีมงานใส่รหัสแขก แขกยืนหน้าตรงให้วัดโครงหน้าประมาณ 2 วินาที แล้วถ่ายรูปที่เหลือต่อทันที คะแนนและแถบรูปถูกส่งเบื้องหลัง
   ใช้รหัสสถานี ซึ่งส่งคะแนนได้แต่ดูอันดับไม่ได้ */
{
const KEY = 'bme-booth', mem = Object.assign({key:'', station:'1', device:'', cap:4}, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch {} };
let memes = {m:presetMeme('m'), f:presetMeme('f')}, guest = null, shots = [], slot = 0, sim = 0, busy = false;
const FINAL = () => $('final').checked, show = v => { for (const x of ['ask', 'play1', 'result']) $(x).hidden = x !== v; $('card').hidden = v !== 'result' || FINAL(); $('play').hidden = !$('card').hidden; if (v === 'ask') { $('code').value = ''; $('redo').hidden = true; $('code').focus(); } };
const why = e => e instanceof Refused ? e.message : 'เชื่อมต่อระบบกลางไม่ได้ ตรวจอินเทอร์เน็ต';

/* ---------- คิวส่งข้อมูล: เก็บในเครื่องก่อนส่ง เน็ตหลุดหรือปิดหน้าแล้วข้อมูลไม่หาย ---------- */
let pending = [], sending = false;
const showPending = t => say('pend', t || (pending.length ? `รอส่ง ${pending.length} รายการ` : 'ส่งข้อมูลครบแล้ว'));
async function queue(msg) { pending.push({...msg, nonce:crypto.randomUUID()}); await demoDb.set('pending', pending); flush(); }
async function flush() {
  if (sending) return; sending = true;
  while (pending.length) {
    showPending(); try { await api({...pending[0], key:mem.key}, 3); }
    catch (e) { if (!(e instanceof Refused)) { showPending(`เน็ตมีปัญหา เก็บไว้ในเครื่อง ${pending.length} รายการ กำลังลองใหม่`); await sleep(5000); continue; } say('msg', `รหัส ${pending[0].code}: ${e.message}`); if (/รหัสสถานี/.test(e.message)) break; }
    pending.shift(); await demoDb.set('pending', pending);
  }
  sending = false; showPending();
}
onbeforeunload = e => { if (pending.length) e.preventDefault(); };

/* ---------- เรียกแขก ---------- */
let again = null; // แขกที่ถ่ายครบแล้วแต่รูปเสียหรือหาย ถ่ายใหม่ได้โดยไม่แตะคะแนน
function ready(g, redo = false) {
  guest = g; g.redo = redo; slot = 0; say('msg', ''); say('who', `${g.nick} BME รุ่น ${g.gen}`); paintMeme($('meme'), memes[g.g]); $('nBox').hidden = FINAL();
  $('n').replaceChildren(...Array.from({length:mem.cap}, (_, i) => el('option', {value:i + 1, textContent:`${i + 1} รูป`}))); $('n').value = Math.min(mem.cap, g.bgs.length || 1); show('play1'); $('start').focus();
}
$('redo').onclick = () => ready(again, true);
$('find').onsubmit = async e => {
  e.preventDefault(); const code = $('code').value.trim(); if (!/^\d+$/.test(code) || busy) return; busy = true; $('redo').hidden = true; say('msg', 'กำลังค้นหา');
  try {
    const g = await api({a:'who', key:mem.key, code, round:FINAL() ? 'final' : ''}, 3), max = FINAL() ? CONFIG.FINAL_TRIES : CONFIG.MAX_TRIES;
    g.tries += pending.filter(p => p.a === 'score' && p.id === g.id && p.round === (FINAL() ? 'final' : '')).length;
    const lost = pending.filter(p => p.a === 'score' && p.id === g.id).map(p => p.sim); if (g.sim == null && lost.length) g.sim = Math.max(...lost);
    if (g.tries >= max) { say('msg', `${g.nick} รหัส ${g.code} ถ่ายรูปคิดคะแนนครบ ${max} ครั้งแล้ว`); if (!FINAL() && ['', 'wait'].includes(g.strip) && g.sim != null) { again = g; $('redo').hidden = false; } }
    else ready(g);
  } catch (x) { say('msg', why(x)); } busy = false;
};
const ui = {big(t, n) { $('count').replaceChildren(t, ...(n == null ? [] : [el('big', {textContent:n})])); }, hint(t) { say('hint', t); }};
$('cancel').onclick = () => { if (busy) { if (!guest?.redo) Cam.cancel?.(); } else { guest = null; say('msg', ''); show('ask'); } };

/* ---------- ถ่ายรูปคิดคะแนน ---------- */
async function play() {
  if (busy || !guest) return; busy = true; $('start').disabled = $('n').disabled = true; say('msg', '');
  if (guest.redo) { say('like', ''); for (let i = 3; i; i--) { ui.big('มองกล้อง', i); beep(390); await sleep(1000); } ui.big('', null); beep(1200, .3); const c = el('canvas', {width:720, height:960, focusY:.47}); cover(c.getContext('2d'), $('cam'), 720, 960); sim = guest.sim; shots = [{photo:c, bg:bgOf(0)}]; }
  else {
    const r = await measure(ui, guest.g, memes[guest.g].f);
    if (r.error) { busy = false; $('start').disabled = $('n').disabled = false; return say('msg', r.error + ' ยังไม่นับครั้ง'); } // จับหน้าไม่ได้หรือกดยกเลิก ถ่ายใหม่ได้
    guest.tries++; sim = r.sim; say('like', r.like.length ? 'คล้ายมีมตรง ' + r.like.join(' และ ') : ''); shots = [{photo:r.pic, bg:bgOf(0)}];
    queue({a:'score', id:guest.id, code:guest.code, n:guest.tries, sim:r.sim, avg:r.avg, jpg:toJpeg(r.pic, .88), round:FINAL() ? 'final' : '', station:+mem.station});
  }
  busy = false; $('start').disabled = $('n').disabled = false; say('got', FINAL() ? `${guest.nick} ครั้งที่ ${guest.tries} จาก ${CONFIG.FINAL_TRIES}` : `${guest.nick} หน้าเหมือนมีม`); say('gotN', points(sim).toFixed(1));
  $('after').hidden = FINAL(); $('finalActs').hidden = !FINAL(); $('again').hidden = guest.tries >= CONFIG.FINAL_TRIES;
  if (!FINAL()) { $('qr').innerHTML = qrSvg(new URL('.', location.href).href.split(/[?#]/)[0] + '?p=' + guest.id); $('result').querySelector('details').open = false; $('card').removeAttribute('src'); if (+$('n').value > 1) await extras(); draw(); }
  show('result');
}
const bgOf = i => { const b = guest.bgs[i] || guest.bgs[guest.bgs.length - 1]; return b === 'none' || BACKGROUNDS.some(x => x.id === b) ? b : BACKGROUNDS[0].id; }; // พื้นหลังที่แขกเลือกไว้ในมือถือ
async function extras() { // รูปที่ 2 ถึง 4 ไม่คิดคะแนน ถ่ายต่อเนื่องโดยไม่ต้องกดปุ่ม
  busy = true; $('start').disabled = $('n').disabled = $('cancel').disabled = true; $('play').hidden = false; $('card').hidden = true; $('play').classList.add('wide'); const n = +$('n').value; shots.length = 1; Model.seg().then(() => cutFirst()).catch(() => {});
  for (let k = 1; k < n; k++) { ui.hint(`รูปที่ ${k + 1} จาก ${n} ไม่คิดคะแนน`); for (let i = k === 1 ? CONFIG.GROUP_SECONDS : 2; i; i--) { ui.big(k === 1 ? 'ชวนเพื่อนเข้ามาได้เลย' : 'เปลี่ยนท่า', i); beep(390); await sleep(1000); } ui.big('', null); beep(1200, .3);
    const c = el('canvas', {width:960, height:720}); cover(c.getContext('2d'), $('cam'), 960, 720); shots[k] = {photo:c, bg:bgOf(k)}; await sleep(350); }
  $('play').classList.remove('wide'); ui.hint(''); busy = false; $('start').disabled = $('n').disabled = $('cancel').disabled = false;
}
const cutFirst = async () => { const s = shots[0]; s.man ||= await cutOut(s.photo); }; // ตัดพื้นหลังรูปแรกระหว่างนับถอยหลัง
$('retake').onclick = async () => { if (busy) return; show('play1'); await extras(); draw(); show('result'); };
$('start').onclick = play; $('again').onclick = () => { show('play1'); play(); };

/* ---------- แถบรูป ---------- */
let work = Promise.resolve();
function draw() { // work = Promise ของแถบรูปล่าสุด
  const set = shots, g = guest, v = sim, photos = set.map(s => s.photo); slot = Math.min(slot, set.length - 1); const cur = set[slot]; $('retake').hidden = set.length < 2; say('bgT', `พื้นหลังของรูปที่ ${slot + 1}`);
  bgSlots($('slots'), set.map(s => s.bg), slot, i => { slot = i; draw(); }, photos); bgChips($('bgs'), cur.bg, id => { cur.bg = id; draw(); }, cur.photo);
  work = work.catch(() => {}).then(async () => { for (const s of set) if (!s.man && s.bg !== 'none') s.man = await cutOut(s.photo).catch(e => { console.error(e); return null; }); const c = await makeStrip({shots:set, name:g.nick, gen:g.gen, code:g.code, sim:v, meme:memes[g.g]}); if (guest === g) $('card').src = toJpeg(c, .8); return c; });
}
$('done').onclick = () => { // ไม่ต้องรอส่ง เรียกคนถัดไปได้ทันที
  if (!guest || busy) return; const g = guest, w = work; guest = null; slot = 0; say('msg', ''); show('ask'); w.then(c => queue({a:'strip', id:g.id, code:g.code, jpg:toJpeg(c, .92)})).catch(e => { console.error(e); say('msg', `ทำแถบรูปของรหัส ${g.code} ไม่สำเร็จ เรียกรหัสนี้อีกครั้งแล้วกดถ่ายรูปใหม่`); });
};
$('done2').onclick = () => { guest = null; show('ask'); };

/* ---------- ตั้งค่าเครื่อง ---------- */
async function camera() {
  await Cam.open($('cam'), 'user', mem.device).catch(e => { if (!mem.device) throw e; mem.device = ''; return Cam.open($('cam')); }); const now = Cam.stream.getVideoTracks()[0].getSettings();
  $('device').replaceChildren(...(await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput').map((d, i) => el('option', {value:d.deviceId, textContent:d.label || `กล้อง ${i + 1}`, selected:d.deviceId === now.deviceId})));
}
$('device').onchange = async () => { mem.device = $('device').value; keep(); try { await camera(); } catch (e) { say('msg', camError(e)); } };
$('cap').value = mem.cap; $('cap').onchange = () => { mem.cap = +$('cap').value; keep(); };
$('final').onchange = () => { if (busy) { $('final').checked = !$('final').checked; return; } document.body.classList.toggle('final', FINAL()); guest = null; say('askT', FINAL() ? 'รอบตัดสิน พิมพ์รหัสผู้เข้ารอบ' : 'พิมพ์รหัสของแขก'); show('ask'); };
$('logout').onclick = () => { mem.key = ''; keep(); location.reload(); };
$('login').onsubmit = async e => {
  e.preventDefault(); const b = $('login').querySelector('.go'); b.disabled = true; mem.key = $('key').value.trim(); mem.station = $('station').value; say('loginErr', 'กำลังเตรียมกล้องและโมเดล');
  try {
    await api({a:'station', key:mem.key}, 3); keep(); await Model.load(); await camera(); const c = await api({a:'config'}); for (const g of ['m', 'f']) memes[g] = readMeme(g, c.memes?.[g]);
    $('login').hidden = true; $('app').hidden = false; say('where', `เครื่องที่ ${mem.station}`); show('ask'); pending = [...await demoDb.get('pending') || [], ...pending]; flush(); Model.seg().catch(() => {});
  } catch (x) { console.error(x); say('loginErr', x.name && /NotAllowed|NotFound|NotReadable|Overconstrained/.test(x.name) ? camError(x) : why(x)); } b.disabled = false;
};
$('demo').hidden = !DEMO; $('key').value = DEMO ? 'demo' : mem.key; $('station').value = mem.station; $('login').hidden = false;
}
