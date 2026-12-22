/* หน้าแขก: ลงทะเบียน > เลือกแบบแถบรูประหว่างรอคิว > ไปถ่ายที่บูธ > รับ PNG และรอพิมพ์
   หน้านี้ไม่ใช้กล้อง ทุกรูปถ่ายที่บูธ
   ?p=รหัสลับ เปิดหน้าของแขกคนนั้น, ?desk=1 โน้ตบุ๊กกลางสำหรับลงทะเบียนให้คนไม่มีมือถือ */
{
const KEY = 'bme-guest2', Q = new URLSearchParams(location.search), DESK = Q.has('desk'), VIEWS = ['form', 'wait', 'done'];
let me = null, info = null, memes = {m:presetMeme('m'), f:presetMeme('f')}, bgs = [BACKGROUNDS[0].id], slot = 0, strip = null, view = 'form';
const step = v => { view = v; for (const x of VIEWS) $(x).hidden = x !== v; scrollTo(0, 0); };
const remember = () => { if (!DESK) try { localStorage.setItem(KEY, JSON.stringify(me)); } catch {} };
const oops = (id, e) => say(id, e instanceof Refused ? e.message : 'เชื่อมต่อไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง');
const myLink = () => new URL('.', location.href).href.split(/[?#]/)[0] + '?p=' + me.id;

// ถ้าเปิดจากแชต LINE ให้ย้ายไปเบราว์เซอร์หลักของเครื่อง เพื่อให้บันทึกรูปได้
if (/\bLine\//i.test(navigator.userAgent) && !Q.has('openExternalBrowser')) { Q.set('openExternalBrowser', '1'); location.replace(location.pathname + '?' + Q); }

/* ---------- ฟอร์ม ---------- */
$('demo').hidden = !DEMO; $('logo').src = LOGO; say('event', CONFIG.EVENT); say('privacy', 'ยินยอมตามนี้: ' + CONFIG.PRIVACY);
$('gen').append(el('option', {value:'', textContent:'เลือกรุ่น'}), ...Array.from({length:CONFIG.MAX_GEN}, (_, i) => el('option', {value:i + 1, textContent:'รุ่น ' + (i + 1)})));
$('gens').append(...Array.from({length:CONFIG.MAX_GEN}, (_, i) => { const n = i + 1, c = el('input', {type:'checkbox'}); c.setAttribute('aria-label', 'รุ่น ' + n);
  c.onchange = () => { if (!c.checked) return $('ln' + n).closest('label').remove(); const row = el('label', {}, el('span', {textContent:'รุ่น ' + n}), el('input', {type:'text', id:'ln' + n, maxLength:40, placeholder:'ชื่อเล่น'})); row.dataset.n = n; const after = [...$('line').children].find(x => +x.dataset.n > n); $('line').insertBefore(row, after || null); $('ln' + n).focus(); };
  return el('label', {}, c, String(n)); }));
document.querySelectorAll('[data-who]').forEach(f => { const inp = f.querySelector('[type=text]'), cs = [...f.querySelectorAll('[type=checkbox]')]; cs.forEach(c => c.onchange = () => { cs.forEach(o => { if (o !== c) o.checked = false; }); inp.disabled = c.checked; if (c.checked) inp.value = ''; }); });
const who = k => $(k).value.trim() || document.querySelector(`[data-who=${k}] :checked`)?.value || '';
$('form').oninput = () => say('err', '');
$('form').onsubmit = e => {
  e.preventDefault(); const v = k => $(k).value.trim().replace(/\s+/g, ' ');
  const form = {first:v('first'), last:v('last'), nick:v('nick'), gen:+$('gen').value, g:document.querySelector('[name=g]:checked')?.value || '', senior:who('senior'), junior:who('junior'),
    lineId:v('lineId'),
    line:[...$('line').children].map(r => ({gen:+r.dataset.n, nick:r.querySelector('input').value.trim()}))};
  const bad = [[!form.first, 'กรอกชื่อ', 'first'], [!form.last, 'กรอกนามสกุล', 'last'], [!form.nick, 'กรอกชื่อเล่น', 'nick'], [!form.gen, 'เลือกรุ่น BME', 'gen'], [!form.g, 'เลือกสายที่แข่ง ชายหรือหญิง'], [!form.senior, 'กรอกพี่รหัส หรือเลือกจำไม่ได้', 'senior'], [!form.junior, 'กรอกน้องรหัส หรือเลือกจำไม่ได้', 'junior'],
    ...form.line.map(l => [!l.nick, `กรอกชื่อเล่นของคนรุ่น ${l.gen} หรือแตะเลขรุ่นอีกครั้งเพื่อเอาออก`, 'ln' + l.gen]), [!$('agree').checked, 'กดยินยอมก่อนลงทะเบียน', 'agree']].find(b => b[0]);
  if (bad) { say('err', bad[1]); if (bad[2]) $(bad[2]).focus(); return; }
  me = me?.id && !me.reg ? {...me, form} : {id:crypto.randomUUID(), form}; remember(); register();
};
async function register() { // ส่งซ้ำได้ ระบบกลางจำ id เดิมและให้รหัสเดิม
  const b = $('form').querySelector('.go'); b.disabled = true; say('err', ''); b.textContent = 'กำลังลงทะเบียน';
  try { await api({a:'reg', id:me.id, form:me.form}, 8); me.reg = true; delete me.form; remember(); await refresh(); }
  catch (e) { oops('err', e); } b.disabled = false; b.textContent = 'ลงทะเบียน';
}

/* ---------- สถานะของฉัน ---------- */
const STATE = {
  wait:['รูปอยู่ในคิวพิมพ์', 'บันทึกรูปไว้ดูก่อนได้เลย เมื่อพิมพ์เสร็จให้มารับที่บูธ โดยบอกรหัสนี้'], sent:['รูปกำลังพิมพ์', 'บันทึกรูปไว้ดูก่อนได้เลย อีกสักครู่มารับที่บูธ โดยบอกรหัสนี้'],
  ready:['รูปเสร็จแล้ว มารับที่บูธได้เลย', 'บอกรหัสนี้กับทีมงาน ถ้ายังไม่สะดวก เราเก็บไว้ให้ที่บูธ'], picked:['รับรูปแล้ว ขอบคุณที่มาร่วมงาน', ''],
};
async function refresh() { // ถามสถานะ แล้วไปหน้าที่ถูกต้อง
  const old = info?.state; info = await api({a:'me', id:me.id}, 3); document.querySelectorAll('.code').forEach(n => { n.textContent = info.code; });
  document.querySelectorAll('.line-btn').forEach(n => { n.hidden = !CONFIG.LINE_OA || info.line || DESK; n.href = `https://line.me/R/oaMessage/${encodeURIComponent(CONFIG.LINE_OA)}/?${encodeURIComponent(info.code + '-' + info.pin)}`; });
  if (info.state === 'none' || info.state === 'scored') return showWait();
  if (view === 'done' && old === info.state) return; await showDone();
}
function showWait() {
  if (view === 'wait') return; step('wait'); say('hello', `${info.nick} ลงทะเบียนเรียบร้อยแล้ว`); paintMeme($('meme'), memes[info.g]); $('next').hidden = $('deskQr').hidden = !DESK; $('check').hidden = DESK; say('msgWait', ''); if (info.bgs?.length) bgs = info.bgs; slot = 0; drawPref();
  if (DESK) addScript('vendor/qrcode.js').then(() => { $('qr').innerHTML = qrSvg(myLink()); });
}
async function showDone() {
  const [t, more] = STATE[info.state]; step('done'); say('state', t); say('stateMore', more); say('msgDone', '');
  if (!strip) { say('msgDone', 'กำลังโหลดรูป'); const r = await api({a:'me', id:me.id, pic:true}, 4); strip = await loadImg(r.jpg); say('msgDone', ''); }
  $('card2').src = strip.src;
}
$('check').onclick = async () => { $('check').disabled = true; say('msgWait', 'กำลังเช็ก'); try { await refresh(); say('msgWait', view === 'wait' ? 'ยังไม่พบรูปจากบูธ ถ้าเพิ่งถ่ายเสร็จ รอสักครู่แล้วกดอีกครั้ง' : ''); } catch (e) { oops('msgWait', e); } $('check').disabled = false; };
$('recheck').onclick = async () => { $('recheck').disabled = true; try { await refresh(); say('msgDone', 'อัปเดตแล้ว'); } catch (e) { oops('msgDone', e); } $('recheck').disabled = false; };
(function poll() { setTimeout(async () => { if (!document.hidden && me?.reg && !DESK && (view === 'wait' || (view === 'done' && info.state !== 'picked'))) await refresh().catch(() => {}); poll(); }, 50000 + Math.random() * 20000); })();

/* ---------- เลือกแบบแถบรูป บูธจะเห็นตัวเลือกนี้เมื่อพิมพ์รหัส ---------- */
$('layout').append(...[1, 2, 3, 4].map(n => { const i = el('input', {type:'radio', name:'n', value:n}); i.onchange = () => { while (bgs.length < n) bgs.push(bgs[bgs.length - 1]); bgs.length = n; slot = 0; drawPref(); savePref(); }; return el('label', {}, i, `${n} รูป`); }));
async function drawPref() {
  document.querySelector(`#layout [value="${bgs.length}"]`).checked = true; slot = Math.min(slot, bgs.length - 1); say('bgT', `พื้นหลังของรูปที่ ${slot + 1}`);
  await bgSlots($('slots'), bgs, slot, i => { slot = i; drawPref(); }); await bgChips($('bgs'), bgs[slot], id => { bgs[slot] = id; drawPref(); savePref(); });
}
let timer, saving = Promise.resolve();
function savePref() { // รอให้หยุดกดก่อน แล้วส่งทีละครั้งตามลำดับ
  clearTimeout(timer); say('saved', 'กำลังบันทึกตัวเลือก'); const id = me.id;
  timer = setTimeout(() => { const pick = [...bgs]; saving = saving.then(() => api({a:'pref', id, bgs:pick}, 5)).then(() => say('saved', 'บันทึกตัวเลือกแล้ว')).catch(e => oops('saved', e)); }, 700);
}

/* ---------- บันทึกรูป ---------- */
$('save').onclick = async () => {
  try { const c = el('canvas', {width:600, height:1800}); c.getContext('2d').drawImage(strip, 0, 0, 600, 1800); await saveFile(await new Promise(ok => c.toBlob(ok, 'image/png')), `BME25-${info.code}.png`); }
  catch (e) { if (e.name !== 'AbortError') say('msgDone', 'กดค้างที่รูปแล้วเลือกบันทึกรูปภาพ'); }
};
$('next').onclick = () => { me = info = strip = null; bgs = [BACKGROUNDS[0].id]; $('form').reset(); $('line').replaceChildren(); document.querySelectorAll('[data-who] [type=text]').forEach(i => { i.disabled = false; }); step('form'); };

/* ---------- เริ่มต้น ---------- */
api({a:'config'}).then(c => { for (const g of ['m', 'f']) memes[g] = readMeme(g, c.memes?.[g]); if (view === 'wait') paintMeme($('meme'), memes[info.g]); if (!c.open && !me) say('err', 'ปิดรับลงทะเบียนแล้ว'); }).catch(() => {});
if (!DESK) { if (Q.get('p')) { me = {id:Q.get('p'), reg:true}; remember(); } else try { me = JSON.parse(localStorage.getItem(KEY)); } catch {} }
step('form');
if (me?.reg) (async function resume() { // เปิดหน้าเดิมอีกครั้ง ไม่ต้องกรอกใหม่
  $('form').hidden = true; try { await refresh(); } catch (e) { if (e instanceof Refused) { me = null; try { localStorage.removeItem(KEY); } catch {} step('form'); } else { step('wait'); $('meme').replaceChildren(); oops('msgWait', e); } }
})();
}
