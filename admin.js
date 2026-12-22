/* หน้าผู้ดูแล: ต้องมีรหัสผู้ดูแลจึงอ่านข้อมูลได้ แขกไม่เห็นหน้านี้และไม่เห็นอันดับ */
{
const KEY = 'bme-admin', SIDE = {m:'ชาย', f:'หญิง'};
const mem = Object.assign({key:'', out:{}}, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch {} };
const ask = (a, x = {}, tries = 3) => api({a, key:mem.key, ...x}, tries);
let data = {regs:[], scores:[], strips:[], keys:{}, open:true, folder:''}, view = 'rank', shown = 0, picked = new Set(), memes = {};

/* ---------- รูปโหลดตามต้องการ เก็บไว้ในหน่วยความจำ ---------- */
const pics = new Map(); const lanes = Array(4).fill(Promise.resolve()); let turn = 0; // โหลดพร้อมกันไม่เกิน 4 รูป
const photo = file => { if (!pics.has(file)) { const n = turn++ % 4, p = lanes[n].then(() => ask('photo', {file})).then(r => r.jpg); lanes[n] = p.catch(() => {}); p.catch(() => pics.delete(file)); pics.set(file, p); } return pics.get(file); };
const eye = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { eye.unobserve(e.target); const i = e.target; photo(i.dataset.f).then(j => i.replaceWith(el('img', {src:j, alt:i.dataset.a || ''}))).catch(() => {}); } }), {rootMargin:'100px'});
const lazy = (file, alt) => { const i = el('i'); if (file) { i.dataset.f = file; i.dataset.a = alt; eye.observe(i); } return i; };

/* ---------- รวมคะแนน: ชื่อ นามสกุล รุ่น และสายเดียวกันนับเป็นคนเดียว ---------- */
const personKey = r => [r.first, r.last, r.gen, r.g].join('|').toLowerCase().replace(/\s+/g, '');
function people() {
  const byId = {}, all = new Map();
  for (const r of data.regs) { const k = personKey(r); if (!all.has(k)) all.set(k, {...r, key:k, n:0, best:null, final:null, strip:null, code:r.code}); byId[r.id] = all.get(k); }
  for (const s of data.scores) { const p = byId[s.id]; if (!p) continue; if (s.round === 'final') { (p.shots ||= []).push(s); continue; } p.n++; if (!p.best || s.sim > p.best.sim || (s.sim === p.best.sim && s.avg > p.best.avg)) p.best = s; }
  for (const p of all.values()) if (p.shots) { const mean = k => p.shots.reduce((t, s) => t + s[k], 0) / p.shots.length; p.final = {...p.shots[0], sim:mean('sim'), avg:mean('avg'), count:p.shots.length}; } // รอบตัดสินใช้ค่าเฉลี่ยทุกครั้ง ลดความคลาดเคลื่อน
  for (const c of data.strips) if (byId[c.id]) byId[c.id].strip = c;
  return [...all.values()];
}
const better = k => (a, b) => b[k].sim - a[k].sim || b[k].avg - a[k].avg || a[k].t - b[k].t;
const ranking = g => people().filter(p => p.g === g && p.best && !mem.out[p.key]).sort(better('best')); // รอบแรก
const finals = g => people().filter(p => p.g === g && p.final && !mem.out[p.key]).sort(better('final')); // รอบตัดสิน
const winners = g => { const f = finals(g); return f.length >= 2 ? f : ranking(g); }; // มีผลรอบตัดสินแล้วให้ใช้รอบตัดสิน
const score = p => p.final && finals(p.g).length >= 2 ? p.final : p.best;
const full = p => `${p.first} ${p.last}`, pt = s => points(s.sim).toFixed(1), pts = p => pt(p.best);

/* ---------- แสดงผล ---------- */
function draw() {
  for (const v of ['rank', 'print', 'people', 'win', 'meme', 'link']) $(v).hidden = v !== view;
  document.querySelectorAll('#nav button').forEach(b => b.dataset.v === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  ({rank:drawRank, print:drawPrint, people:drawPeople, win:drawWin, meme:drawMemes, link:drawLink})[view]();
}
function drawRank() {
  const ps = people(), mid = n => { const a = data.scores.filter(s => s.station === n && s.round !== 'final').map(s => points(s.sim)).sort((x, y) => x - y); return a.length ? `${a[a.length >> 1].toFixed(0)} (${a.length} คน)` : ''; };
  const st = [['ลงทะเบียน', ps.length], ['ถ่ายแล้ว', ps.filter(p => p.best).length], ...[...new Set(data.scores.map(s => s.station))].filter(Boolean).sort().slice(0, 4).map(n => [`คะแนนกลาง เครื่องที่ ${n}`, mid(n)]).filter(x => x[1])];
  $('stats').replaceChildren(...st.map(([t, n]) => el('div', {}, el('b', {textContent:n}), t)));
  say('toggle', data.open ? 'ปิดรับลงทะเบียน' : 'เปิดรับลงทะเบียนอีกครั้ง');
  $('boards').replaceChildren(...['m', 'f'].map(g => {
    const list = ranking(g), fin = finals(g), out = ps.filter(p => p.g === g && p.best && mem.out[p.key]), box = el('div', {className:'sheet'}, el('h2', {textContent:`สาย${SIDE[g]}`})); box.style.gap = 0;
    const row = (p, i, s, cls) => { const b = el('button', {textContent:i ? 'ตัดสิทธิ์' : 'คืนสิทธิ์', onclick:() => { if (i) mem.out[p.key] = 1; else delete mem.out[p.key]; keep(); draw(); }}); b.setAttribute('aria-label', b.textContent + ' ' + full(p)); return el('div', {className:'rk ' + cls}, el('b', {textContent:i || '-'}), lazy(s.file, full(p)), el('span', {}, `${p.code} ${full(p)}`, el('small', {textContent:`${p.nick} รุ่น ${p.gen}${i ? '' : ' ตัดสิทธิ์แล้ว'}${s.count ? ` ถ่าย ${s.count} จาก ${CONFIG.FINAL_TRIES} ครั้ง` : ''}`})), el('b', {textContent:pt(s)}), b); };
    if (fin.length) box.append(el('h3', {textContent:'รอบตัดสิน'}), ...fin.map((p, i) => row(p, i + 1, p.final, i < 2 ? 'win' : '')), el('h3', {textContent:'รอบแรก', style:'margin-top:16px'}));
    else if (list.length) box.append(el('p', {className:'sub', textContent:`เรียก ${CONFIG.FINALISTS} อันดับแรกเข้ารอบตัดสิน: รหัส ${list.slice(0, CONFIG.FINALISTS).map(p => p.code).join(', ')}`}));
    if (!list.length) box.append(el('p', {textContent:'ยังไม่มีคะแนน'}));
    box.append(...list.slice(0, 50).map((p, i) => row(p, i + 1, p.best, i < CONFIG.FINALISTS && !fin.length ? 'win' : '')), ...out.map(p => row(p, 0, p.best, ''))); return box; }));
}

/* ---------- คิวพิมพ์: รอพิมพ์ > กำลังพิมพ์ > รอรับ > รับแล้ว ---------- */
const TH = {wait:'รอพิมพ์', sent:'กำลังพิมพ์', ready:'รอรับ', picked:'รับแล้ว'};
function strips() { const who = Object.fromEntries(data.regs.map(r => [r.id, r])); return data.strips.filter(c => who[c.id]).map(c => ({...c, r:who[c.id]})).sort((a, b) => a.t - b.t); } // ตามลำดับที่ถ่าย
const inState = s => strips().filter(c => c.state === s);
const nextUp = () => inState('wait').slice(0, +$('batch').value);
function drawPrint() {
  const all = strips(), n = s => all.filter(c => c.state === s).length, up = nextUp(), sent = inState('sent'), ready = inState('ready');
  $('qStats').replaceChildren(...['wait', 'sent', 'ready', 'picked'].map(s => el('div', {}, el('b', {textContent:n(s)}), TH[s])));
  say('nextInfo', up.length ? `ชุดถัดไป ${up.length} คน ใช้กระดาษ ${Math.ceil(up.length / 2)} แผ่น` : 'ยังไม่มีรูปรอพิมพ์'); $('doPrint').disabled = !up.length || printing;
  $('cutting').replaceChildren(...sent.map(c => el('b', {textContent:c.code}))); $('ready').disabled = $('undo').disabled = !sent.length;
  $('left').replaceChildren(...ready.map(c => el('tr', {}, ...[c.code, full(c.r), c.r.gen, c.r.lineId || '', c.told || (c.r.lineOn ? '' : 'ไม่ได้ผูก LINE')].map(t => el('td', {textContent:t}))))); $('callCodes').replaceChildren(...ready.map(c => el('b', {textContent:c.code})));
  $('folder').hidden = !/^https:\/\//.test(data.folder); $('folder').href = data.folder || '#';
  const sig = JSON.stringify(all.map(c => [c.file, c.state])); if (drawPrint.sig !== sig) { drawPrint.sig = sig; $('queue').replaceChildren(...all.map(c => { const i = el('input', {type:'checkbox', checked:picked.has(c.id), onchange:() => { i.checked ? picked.add(c.id) : picked.delete(c.id); $('reprint').disabled = !picked.size; }}); return el('label', {}, lazy(c.file, ''), i, ` ${c.code} ${c.r.nick} รุ่น ${c.r.gen} ${TH[c.state]}`); })); if (!all.length) $('queue').append(el('p', {textContent:'ยังไม่มีรูปในคิว'})); }
}
let printing = false;
async function printStrips(q) { // สองคนต่อกระดาษ 4x6 หนึ่งแผ่น
  printing = true; $('doPrint').disabled = $('reprint').disabled = true;
  try { const load = q.map(c => photo(c.file)), im = []; for (const [i, p] of load.entries()) { say('msg', `กำลังโหลดรูป ${i + 1} จาก ${q.length}`); im.push(await loadImg(await p)); }
    const sheets = []; for (let i = 0; i < im.length; i += 2) sheets.push(await loadImg(toJpeg(stripSheet(im[i], im[i + 1]), .93))); $('paper').replaceChildren(...sheets); return true; }
  catch (e) { say('msg', 'โหลดรูปไม่สำเร็จ ลองอีกครั้ง: ' + e.message); return false; } finally { printing = false; $('reprint').disabled = !picked.size; }
}
async function setState(ids, state) { const r = await ask('state', {ids, state}, 5); for (const c of data.strips) if (ids.includes(c.id)) c.state = state; drawPrint(); return r; }
$('doPrint').onclick = async () => { // จองคิวก่อนพิมพ์ บูธจะส่งรูปทับไม่ได้แล้ว
  await load(true); const ids = nextUp().map(c => c.id); if (!ids.length) return drawPrint();
  try { await setState(ids, 'sent'); await load(true); if (!await printStrips(strips().filter(c => ids.includes(c.id)))) { const keepMsg = $('msg').textContent; await setState(ids, 'wait'); say('msg', keepMsg); return; } say('msg', `ส่งไปพิมพ์ ${Math.ceil(ids.length / 2)} แผ่น`); drawPrint(); window.print(); } catch (e) { say('msg', 'พิมพ์ไม่สำเร็จ: ' + e.message); drawPrint(); }
};
$('batch').onchange = drawPrint;
$('ready').onclick = async () => { const q = inState('sent'); $('ready').disabled = true; try { const r = await setState(q.map(c => c.id), 'ready'); say('msg', `พร้อมรับ ${r.n} คน แจ้งทาง LINE สำเร็จ ${r.pushed} คน ส่งไม่ได้ ${r.failed} คน ไม่ได้ผูก LINE ${r.noLine} คน`); load(false); } catch (e) { say('msg', 'บันทึกไม่สำเร็จ: ' + e.message); drawPrint(); } };
$('undo').onclick = async () => { try { await setState(inState('sent').map(c => c.id), 'wait'); say('msg', 'คืนเข้าคิวพิมพ์แล้ว'); } catch (e) { say('msg', e.message); } };
$('reprint').onclick = async () => { if (await printStrips(strips().filter(c => picked.has(c.id)))) { say('msg', ''); window.print(); } };
$('take').onsubmit = async e => {
  e.preventDefault(); const c = strips().find(x => +x.code === +$('takeCode').value.trim()); if (!c) return say('takeMsg', 'ไม่พบรหัสนี้');
  if (c.state !== 'ready') return say('takeMsg', `${c.code} ${c.r.nick}: ${TH[c.state]}`); try { await setState([c.id], 'picked'); say('takeMsg', `ส่งรูปให้ ${c.r.nick} รุ่น ${c.r.gen} รหัส ${c.code} แล้ว`); $('takeCode').value = ''; } catch (x) { say('takeMsg', 'บันทึกไม่สำเร็จ ลองอีกครั้ง'); } $('takeCode').focus();
};
$('board').onclick = () => { drawPrint(); $('calls').hidden = false; $('calls').requestFullscreen?.().catch(() => {}); }; $('closeCalls').onclick = () => { $('calls').hidden = true; if (document.fullscreenElement) document.exitFullscreen(); };
function drawPeople() {
  const q = $('find').value.trim().toLowerCase();
  $('tb').replaceChildren(...people().filter(p => [p.code, full(p), p.nick, 'รุ่น ' + p.gen, p.senior, p.junior, lineText(p)].join(' ').toLowerCase().includes(q)).map(p => el('tr', {}, ...[new Date(p.t).toLocaleTimeString('th-TH', {hour:'2-digit', minute:'2-digit'}), full(p), p.nick, p.gen, SIDE[p.g], p.senior, p.junior, lineText(p), p.lineId || '', p.best ? pts(p) : '', p.code, p.strip ? TH[p.strip.state] : ''].map(t => el('td', {textContent:t})))));
}
const lineText = p => Array.isArray(p.line) ? p.line.map(l => `รุ่น ${l.gen}: ${l.nick}`).join(', ') : p.line || '';
const ORDER = [['m', 1], ['f', 1], ['m', 0], ['f', 0]]; // เปิดอันดับ 2 ก่อน
function drawWin() {
  $('wins').replaceChildren(...[['m', 0], ['m', 1], ['f', 0], ['f', 1]].map(([g, i]) => { const p = winners(g)[i], open = ORDER.findIndex(o => o[0] === g && o[1] === i) < shown, ph = el('div', {className:'ph'}, open ? (p ? lazy(score(p).file, full(p)) : '-') : '?');
    return el('div', {}, el('b', {textContent:`${SIDE[g]} อันดับ ${i + 1}`}), ph, el('h3', {textContent:open ? (p ? full(p) : 'ไม่มีผู้เล่น') : 'รอเปิดผล'}), el('p', {textContent:open && p ? `${p.nick} รุ่น ${p.gen}` : ' '}), el('strong', {textContent:open && p ? pt(score(p)) : ' '})); }));
  $('reveal').disabled = shown > 3; say('winNote', ['m', 'f'].every(g => finals(g).length >= 2) ? (['m', 'f'].some(g => finals(g).some(p => p.final.count < CONFIG.FINAL_TRIES)) ? `ผลรอบตัดสินยังไม่ครบ บางคนถ่ายไม่ถึง ${CONFIG.FINAL_TRIES} ครั้ง` : 'ผลนี้มาจากค่าเฉลี่ยของรอบตัดสิน') : `ผลนี้ยังเป็นรอบแรก คะแนนอันดับต้นๆ อาจห่างกันน้อยกว่าความคลาดเคลื่อน ควรถ่ายรอบตัดสิน ${CONFIG.FINALISTS} คนแรกของแต่ละสายก่อนประกาศ`);
}
const results = () => ORDER.map(([g, i]) => { const p = winners(g)[i]; return [`รางวัล${SIDE[g]} อันดับ ${i + 1}`, p ? `${full(p)} (${p.nick}) BME รุ่น ${p.gen}` : 'ไม่มีผู้เล่น', p ? `รหัส ${p.code} คะแนน ${pt(score(p))}` : '']; });
$('sheetMc').onclick = () => { $('paper').replaceChildren(el('div', {className:'mc'}, el('h1', {textContent:'ผลเกมหน้าเหมือนมีม'}), el('p', {textContent:CONFIG.EVENT + ' เรียงตามลำดับที่ควรประกาศ'}), ...results().map(([a, b, c]) => el('section', {}, el('h3', {textContent:a}), el('h2', {textContent:b}), el('p', {textContent:c}))))); window.print(); };
$('copyMc').onclick = async () => { try { await navigator.clipboard.writeText(results().map(r => r.join('\n')).join('\n\n')); say('msg', 'คัดลอกผลแล้ว วางส่งให้พิธีกรได้เลย'); } catch { say('msg', 'คัดลอกไม่ได้ในเบราว์เซอร์นี้ ใช้ปุ่มพิมพ์ใบผลแทน'); } };
function drawLink() {
  const base = new URL('.', location.href).href.split(/[?#]/)[0], url = base + '?openExternalBrowser=1'; $('qr').innerHTML = qrSvg(url); say('url', url); say('boothUrl', base + 'booth.html'); say('deskUrl', base + '?desk=1'); say('stationKey', data.keys?.station || '');
  say('lineState', data.line && CONFIG.LINE_OA ? `เชื่อมกับ ${CONFIG.LINE_OA} แล้ว ผูกบัญชีแล้ว ${data.regs.filter(r => r.lineOn).length} คน แพ็กเกจฟรีส่งแจ้งเตือนได้ 300 ข้อความต่อเดือน` : 'ยังไม่ได้เชื่อม LINE ใช้จอเรียกคิวและหน้าสถานะในมือถือแขกแทนได้');
}

/* ---------- ตั้งค่ามีม ---------- */
const dots = {}; // จุดบนใบหน้าที่โมเดลอ่านได้ ใช้ให้ผู้ดูแลตรวจด้วยตา
function drawMemes() {
  $('memes').replaceChildren(...['m', 'f'].map(g => {
    const m = memes[g], box = el('div', {className:'sheet'}), a = el('div', {className:'pic'}), note = el('p', {className:'sub', id:'note-' + g}); paintMeme(a, m);
    if (dots[g]) { const im = a.firstChild; im.decode().then(() => { const c = el('canvas', {width:im.naturalWidth, height:im.naturalHeight}), q = c.getContext('2d'); q.drawImage(im, 0, 0); for (const [x, y] of dots[g]) { q.fillStyle = '#120404'; q.beginPath(); q.arc(x * c.width, y * c.height, c.width / 190, 0, 7); q.fill(); q.fillStyle = '#e0b038'; q.beginPath(); q.arc(x * c.width, y * c.height, c.width / 320, 0, 7); q.fill(); } im.replaceWith(el('img', {src:toJpeg(c, .9), alt:'จุดที่โมเดลอ่านได้บนใบหน้ามีม'})); }).catch(() => {}); }
    const name = el('input', {type:'text', value:m.name, maxLength:40, onchange:() => { m.name = name.value; }}); name.setAttribute('aria-label', 'ชื่อมีม');
    const t = m.f.tall == null ? [] : target(g, m.f), word = x => Math.abs(x) < .5 ? 'ใกล้ค่าเฉลี่ย' : (Math.abs(x) > 1.5 ? 'ต่างมาก ' : 'ต่างเล็กน้อย ') + (x > 0 ? '(มากกว่า)' : '(น้อยกว่า)');
    box.append(el('h2', {textContent:`มีมสาย${SIDE[g]}`}), a, note, name, el('div', {className:'tools'}, el('button', {textContent:'เลือกรูปมีม', onclick:() => { pickFor = g; $('file').click(); }}), el('button', {textContent:'ดูจุดที่โมเดลอ่าน', onclick:() => readDots(g)}), el('button', {className:'go', textContent:'บันทึกขึ้นระบบ', onclick:() => saveMeme(g)})),
      el('h3', {textContent:'สัดส่วนของมีมเทียบกับคนทั่วไป'}), el('div', {className:'shape'}, ...t.flatMap((x, i) => [el('span', {textContent:FEATURES[i][1]}), el('span', {textContent:word(x)})])));
    return box; }));
}
let pickFor = null;
async function readDots(g) { // อ่านรูปมีมใหม่และแสดงจุด
  say('note-' + g, 'กำลังอ่านโครงหน้าจากรูป'); let r = null; try { await Model.load(); r = await faceFromImage(await loadImg(memes[g].img)); } catch (e) { console.error(e); }
  if (r) { memes[g].f = r.f; dots[g] = r.dots; } drawMemes(); say('note-' + g, r ? 'ตรวจว่าจุดตรงกับตา จมูก ปาก และขอบหน้าของมีม' : 'โมเดลไม่เจอใบหน้าในรูปนี้ ใช้รูปที่เห็นหน้าตรงและชัดกว่านี้'); return !!r;
}
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; const u = URL.createObjectURL(f);
  try {
    const im = await loadImg(u); let size = 640, img; do { const k = Math.min(1, size / Math.max(im.naturalWidth, im.naturalHeight)), c = el('canvas', {width:im.naturalWidth * k, height:im.naturalHeight * k}), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); img = toJpeg(c, .8); size *= .85; } while (img.length > 88000);
    const g = pickFor, old = memes[g]; delete dots[g]; memes[g] = {name:f.name.replace(/\.\w+$/, '').slice(0, 40), img, f:{}}; drawMemes(); if (!await readDots(g)) { memes[g] = old; $('memes').querySelectorAll('.pic')[g === 'm' ? 0 : 1].replaceChildren(el('img', {src:old.img, alt:old.name})); }
  } catch (e) { console.error(e); say('msg', 'เปิดรูปนี้ไม่ได้ ลองใช้ไฟล์ JPG หรือ PNG'); } URL.revokeObjectURL(u);
};
async function saveMeme(g) {
  const m = memes[g]; if (m.f.tall == null) return say('note-' + g, 'ยังอ่านโครงหน้าไม่ได้ เลือกรูปอื่น');
  try { say('note-' + g, 'กำลังบันทึก'); await ask('meme', {g, meme:{name:m.name, img:m.img, f:m.f}}); say('note-' + g, 'บันทึกแล้ว แขกที่เปิดหน้าเว็บหลังจากนี้จะเห็นมีมนี้'); } catch (e) { say('note-' + g, 'บันทึกไม่สำเร็จ: ' + e.message); }
}

/* ---------- ปุ่มและการโหลดข้อมูล ---------- */
document.querySelectorAll('#nav button').forEach(b => b.onclick = () => { view = b.dataset.v; say('msg', ''); draw(); });
$('find').oninput = drawPeople; $('reveal').onclick = () => { shown++; drawWin(); beep(700 + shown * 120, .4); }; $('hide').onclick = () => { shown = 0; drawWin(); };
$('refresh').onclick = () => load(true); $('logout').onclick = () => { mem.key = ''; keep(); location.reload(); };
$('toggle').onclick = async () => { try { await ask('open', {open:!data.open}); await load(true); } catch (e) { say('msg', e.message); } };
$('csv').onclick = async () => {
  const q = s => { s = String(s ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }, rank = {}; for (const g of ['m', 'f']) ranking(g).forEach((p, i) => { rank[p.key] = i + 1; });
  const rows = [['เวลา', 'ชื่อ', 'นามสกุล', 'ชื่อเล่น', 'รุ่น', 'สาย', 'พี่รหัส', 'น้องรหัส', 'สายรหัสที่จำได้', 'LINE ID', 'คะแนนรอบแรก', 'อันดับรอบแรก', 'คะแนนรอบตัดสิน', 'รหัส', 'สถานะรูป'], ...people().map(p => [new Date(p.t).toLocaleString('th-TH'), p.first, p.last, p.nick, p.gen, SIDE[p.g], p.senior, p.junior, lineText(p), p.lineId, p.best ? pts(p) : '', rank[p.key] || '', p.final ? pt(p.final) : '', p.code, p.strip ? TH[p.strip.state] : ''])];
  const data = new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], {type:'text/csv'}), filename = 'bme25-registrations.csv';
  try { await saveFile(data, filename); } catch { say('msg', 'ดาวน์โหลดไม่สำเร็จ'); }
};
let loading = false;
async function load(loud) {
  if (loading) return; loading = true;
  try { data = await ask('list', {}, loud ? 3 : 1); if (loud) say('msg', ''); if (['rank', 'people'].includes(view)) draw(); else if (view === 'print') drawPrint(); return true; }
  catch (e) { if (loud) { say('msg', 'โหลดข้อมูลไม่สำเร็จ: ' + e.message); say('loginErr', e instanceof Refused ? e.message : 'เชื่อมต่อระบบกลางไม่ได้ ตรวจ URL ใน config.js และอินเทอร์เน็ต'); } return false; } finally { loading = false; }
}
async function enter() {
  if (!await load(true)) { $('login').hidden = false; return; } keep(); $('login').hidden = true; $('app').hidden = false;
  const c = await api({a:'config'}).catch(() => ({})); for (const g of ['m', 'f']) memes[g] = readMeme(g, c.memes?.[g]); draw(); setInterval(() => { if (!document.hidden) load(false); }, 15000);
}
$('login').onsubmit = e => { e.preventDefault(); mem.key = $('key').value.trim(); say('loginErr', ''); enter(); };
$('demo').hidden = !DEMO; $('logo').src = LOGO; say('event', CONFIG.EVENT); for (const g of ['m', 'f']) memes[g] = presetMeme(g);
if (DEMO || mem.key) enter(); else $('login').hidden = false;
}
