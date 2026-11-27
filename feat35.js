/* ===== v1.35 features: mosques, tasmi, hadith search, duas (Hisn al-Muslim), kids ===== */
const F_CARD = 'background:var(--card);border:1px solid var(--hairline);border-radius:16px';
const F_BTN = 'border:none;border-radius:14px;padding:12px 16px;font-family:inherit;font-size:14px;font-weight:700;color:#fff;background:linear-gradient(135deg,var(--green),var(--green2))';
const F_BTN2 = 'border:1px solid var(--hairline);background:var(--card);color:var(--ink);border-radius:14px;padding:11px 14px;font-family:inherit;font-size:13.5px;font-weight:600';
const F_INP = 'border:1px solid var(--hairline);background:var(--card);color:var(--ink);border-radius:12px;padding:10px 12px;font-family:inherit;font-size:14px;width:100%;box-sizing:border-box';
const fEsc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function fAyah(sn, a) {
  let t = String(Q.surahs[sn - 1].ayahs[a - 1][1]).replace(/^\uFEFF/, '').trim();
  if (a === 1 && sn !== 1 && sn !== 9) { const w = t.split(/\s+/); if (w.length > 4 && fNorm(w[0]) === 'بسم') t = w.slice(4).join(' '); }
  return t;
}
const fNorm = s => String(s).replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '').replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');

/* ---------- المساجد القريبة ---------- */
let mosq = { st: 'idle', list: [], lat: null, lon: null, msg: '' };
function fDist(a, b, c, d) {
  const R = 6371000, r = x => x * Math.PI / 180;
  const dl = r(c - a), dg = r(d - b);
  const h = Math.sin(dl / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dg / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function fDistTxt(m) { return m < 1000 ? ar(Math.round(m / 10) * 10) + ' م' : ar((m / 1000).toFixed(1)) + ' كم'; }
function fOpen(url) { try { if (N && N.openUrl) { N.openUrl(url); return; } } catch (e) {} window.open(url, '_blank'); }
function fGetPos() {
  return new Promise(res => {
    const fb = () => { const c = prayerCity(); res({ lat: c[2], lon: c[3], city: c[1] }); };
    if (!navigator.geolocation) return fb();
    let done = false;
    const t = setTimeout(() => { if (!done) { done = true; fb(); } }, 9000);
    navigator.geolocation.getCurrentPosition(p => { if (done) return; done = true; clearTimeout(t); res({ lat: p.coords.latitude, lon: p.coords.longitude, gps: true }); },
      () => { if (done) return; done = true; clearTimeout(t); fb(); }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 });
  });
}
async function fOverpass(lat, lon, rad) {
  const q = `[out:json][timeout:20];(node(around:${rad},${lat},${lon})["amenity"="place_of_worship"]["religion"="muslim"];way(around:${rad},${lat},${lon})["amenity"="place_of_worship"]["religion"="muslim"];);out center 60;`;
  const mirrors = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
  let err = null;
  for (const u of mirrors) {
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 16000);
      const r = await fetch(u, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl.signal });
      clearTimeout(tm);
      if (!r.ok) throw new Error('http ' + r.status);
      return (await r.json()).elements || [];
    } catch (e) { err = e; }
  }
  throw err;
}
function renderMosque() {
  topbar('المساجد القريبة', 'من خرائط OpenStreetMap المفتوحة', () => go('tools'));
  const v = $('#view');
  const mapsBtn = (lat, lon) => `<button id="mgmaps" style="${F_BTN2};width:100%">ابحث عن مساجد في تطبيق الخرائط</button>`;
  if (mosq.st === 'idle') {
    v.innerHTML = `<div style="padding:60px 20px;text-align:center;color:var(--ink2)">جاري تحديد موقعك…</div>`;
    mosq.st = 'loading';
    fGetPos().then(async p => {
      mosq.lat = p.lat; mosq.lon = p.lon; mosq.gps = !!p.gps; mosq.city = p.city || '';
      if (view !== 'mosque') { mosq.st = 'idle'; return; }
      v.innerHTML = `<div style="padding:60px 20px;text-align:center;color:var(--ink2)">جاري البحث عن المساجد…</div>`;
      try {
        let els = await fOverpass(p.lat, p.lon, 2500);
        if (els.length < 5) els = await fOverpass(p.lat, p.lon, 6000);
        mosq.list = els.map(e => {
          const la = e.lat != null ? e.lat : (e.center && e.center.lat), lo = e.lon != null ? e.lon : (e.center && e.center.lon);
          const t = e.tags || {};
          return { name: t['name:ar'] || t.name || 'مسجد', la, lo, d: fDist(p.lat, p.lon, la, lo) };
        }).filter(x => x.la != null).sort((a, b) => a.d - b.d).slice(0, 30);
        mosq.st = 'ok';
      } catch (e) { mosq.st = 'err'; mosq.msg = String(e && e.message || e).slice(0, 50); }
      if (view === 'mosque') renderMosque();
    });
    return;
  }
  if (mosq.st === 'loading') { v.innerHTML = `<div style="padding:60px 20px;text-align:center;color:var(--ink2)">جاري التحميل…</div>`; return; }
  const where = mosq.gps ? '📍 حسب موقعك الحالي' : '📍 حسب مدينة ' + fEsc(mosq.city || '') + ' (لم يُسمح بتحديد الموقع)';
  v.innerHTML = `<div style="padding:14px;display:flex;flex-direction:column;gap:10px">
    <div style="font-size:12.5px;color:var(--ink2)">${where}</div>
    ${mosq.st === 'err' ? `<div style="${F_CARD};padding:14px;color:var(--ink);font-size:13.5px;line-height:1.9">تعذّر تحميل قائمة المساجد الآن (تحقق من الإنترنت) [${fEsc(mosq.msg)}]. يمكنك البحث مباشرة في تطبيق الخرائط بالزر التالي.</div>` : ''}
    ${mosq.st === 'ok' && !mosq.list.length ? `<div style="${F_CARD};padding:14px;color:var(--ink);font-size:13.5px">لم تظهر مساجد مسجّلة قريبة في الخريطة المفتوحة. جرّب البحث في تطبيق الخرائط.</div>` : ''}
    ${mapsBtn()}
    ${mosq.list.map((m, i) => `<button data-mi="${i}" style="${F_CARD};padding:13px 16px;display:flex;justify-content:space-between;align-items:center;gap:10px;font-family:inherit;text-align:right">
      <span style="font-size:15px;color:var(--ink);font-weight:600">${fEsc(m.name)}</span>
      <span style="font-size:12px;color:var(--green);background:var(--sel);border-radius:999px;padding:4px 10px;white-space:nowrap">${fDistTxt(m.d)}</span></button>`).join('')}
    <button id="mrefresh" style="${F_BTN2}">تحديث</button>
    <div style="font-size:11.5px;color:var(--ink2);line-height:1.8">الأسماء والمواقع من خريطة OpenStreetMap التي يحرّرها الناس، فقد تنقص بعض المساجد. اضغط على مسجد لفتحه في الخرائط.</div>
  </div>`;
  $('#mgmaps').onclick = () => fOpen(`geo:${mosq.lat},${mosq.lon}?q=${encodeURIComponent('مسجد')}`);
  $('#mrefresh').onclick = () => { mosq.st = 'idle'; renderMosque(); };
  v.querySelectorAll('[data-mi]').forEach(b => b.onclick = () => { const m = mosq.list[+b.dataset.mi]; fOpen(`geo:${m.la},${m.lo}?q=${m.la},${m.lo}(${encodeURIComponent(m.name)})`); });
}

/* ---------- تسميع ---------- */
let tas = { s: 1, from: 1, to: 7, cur: 0, rev: 0, hints: 0, done: 0, st: 'setup', byWord: true };
function renderTasmi() {
  topbar('تسميع', 'اختبر حفظك بإخفاء الآيات', () => go('tools'));
  const v = $('#view');
  const sObj = Q.surahs[tas.s - 1];
  if (tas.st === 'setup') {
    v.innerHTML = `<div style="padding:16px;display:flex;flex-direction:column;gap:12px">
      <div style="${F_CARD};padding:14px;font-size:13.5px;color:var(--ink);line-height:1.9">اختر السورة والآيات التي حفظتها. سنُخفي الآية ويظهر لك الكلمات واحدة واحدة كلما احتجت تلميحًا، وأنت تتحقق من نفسك. لا يوجد تعرّف على الصوت.</div>
      <label style="font-size:13px;color:var(--ink2)">السورة<select id="tsur" style="${F_INP}">${Q.surahs.map(s => `<option value="${s.n}" ${s.n === tas.s ? 'selected' : ''}>${s.n}. ${s.name} (${ar(s.count)} آية)</option>`).join('')}</select></label>
      <div style="display:flex;gap:10px">
        <label style="flex:1;font-size:13px;color:var(--ink2)">من آية<input id="tfrom" type="number" min="1" max="${sObj.count}" value="${tas.from}" style="${F_INP}"></label>
        <label style="flex:1;font-size:13px;color:var(--ink2)">إلى آية<input id="tto" type="number" min="1" max="${sObj.count}" value="${Math.min(tas.to, sObj.count)}" style="${F_INP}"></label>
      </div>
      <div style="display:flex;gap:8px">
        <button data-tm="1" style="flex:1;${tas.byWord ? F_BTN : F_BTN2}">كلمة كلمة</button>
        <button data-tm="0" style="flex:1;${!tas.byWord ? F_BTN : F_BTN2}">الآية كاملة</button>
      </div>
      <button id="tstart" style="${F_BTN};padding:14px">ابدأ التسميع</button>
    </div>`;
    $('#tsur').onchange = e => { tas.s = +e.target.value; tas.from = 1; tas.to = Math.min(7, Q.surahs[tas.s - 1].count); renderTasmi(); };
    v.querySelectorAll('[data-tm]').forEach(b => b.onclick = () => { tas.from = +$('#tfrom').value || 1; tas.to = +$('#tto').value || 1; tas.byWord = b.dataset.tm === '1'; renderTasmi(); });
    $('#tstart').onclick = () => {
      let a = Math.round(+$('#tfrom').value), b = Math.round(+$('#tto').value);
      if (!(a >= 1) || !(b >= a) || b > sObj.count) { toast('تأكد من رقم الآية الأولى والأخيرة'); return; }
      tas.from = a; tas.to = b; tas.cur = a; tas.rev = 0; tas.hints = 0; tas.done = 0; tas.st = 'run'; renderTasmi();
    };
    return;
  }
  if (tas.st === 'end') {
    v.innerHTML = `<div style="padding:30px 18px;display:flex;flex-direction:column;gap:14px;align-items:center;text-align:center">
      <div style="font-size:56px">🌟</div>
      <b style="font-size:19px;color:var(--ink)">بارك الله فيك</b>
      <div style="font-size:14px;color:var(--ink2);line-height:1.9">أتممت ${ar(tas.done)} من الآيات في سورة ${sObj.name}${tas.hints ? '، واستعنت بـ' + ar(tas.hints) + ' تلميحات' : ' بدون أي تلميح'}.</div>
      <button id="tagain" style="${F_BTN};width:100%">ابدأ من جديد</button>
      <button id="tback" style="${F_BTN2};width:100%">اختيار آخر</button></div>`;
    $('#tagain').onclick = () => { tas.cur = tas.from; tas.rev = 0; tas.hints = 0; tas.done = 0; tas.st = 'run'; renderTasmi(); };
    $('#tback').onclick = () => { tas.st = 'setup'; renderTasmi(); };
    return;
  }
  const ay = sObj.ayahs[tas.cur - 1];
  const words = fAyah(tas.s, tas.cur).split(/\s+/);
  const nW = words.length;
  const full = tas.rev >= nW;
  const prev = tas.cur > tas.from ? fAyah(tas.s, tas.cur - 1) : '';
  const shown = words.map((w, i) => i < tas.rev ? `<span>${fEsc(w)}</span>` : `<span style="display:inline-block;min-width:${Math.max(26, w.length * 9)}px;height:20px;border-radius:6px;background:var(--hairline);vertical-align:middle"></span>`).join(' ');
  v.innerHTML = `<div style="padding:14px;display:flex;flex-direction:column;gap:12px">
    <div style="display:flex;justify-content:space-between;font-size:12.5px;color:var(--ink2)"><span>سورة ${sObj.name}</span><span>الآية ${ar(tas.cur)} (${ar(tas.cur - tas.from + 1)} من ${ar(tas.to - tas.from + 1)})</span></div>
    <div style="background:var(--hairline);height:6px;border-radius:999px;overflow:hidden"><div style="height:100%;width:${Math.round((tas.cur - tas.from) / (tas.to - tas.from + 1) * 100)}%;background:var(--green)"></div></div>
    ${prev ? `<div style="${F_CARD};padding:12px 14px"><div style="font-size:11.5px;color:var(--gold);margin-bottom:4px">الآية السابقة (للتذكير)</div><div style="font-family:'AmiriQuran','Amiri',serif;font-size:19px;line-height:2.1;color:var(--ink2)">${fEsc(prev)}</div></div>` : '<div style="font-size:12px;color:var(--ink2);text-align:center">ابدأ الآية من ذاكرتك</div>'}
    <div style="${F_CARD};padding:16px 14px;min-height:110px"><div style="font-family:'AmiriQuran','Amiri',serif;font-size:26px;line-height:2.3;color:var(--ink);text-align:center">${shown}</div></div>
    <div style="display:flex;gap:8px">
      <button id="thint" style="${F_BTN2};flex:1" ${full ? 'disabled' : ''}>${tas.byWord ? 'تلميح (كلمة)' : 'تلميح'}</button>
      <button id="treveal" style="${F_BTN2};flex:1" ${full ? 'disabled' : ''}>اكشف الآية</button>
    </div>
    <div style="display:flex;gap:8px">
      <button id="tretry" style="${F_BTN2};flex:1">أعدها</button>
      <button id="tok" style="${F_BTN};flex:1.4">أحسنت، التالية ✓</button>
    </div>
    <button id="tquit" style="${F_BTN2}">إنهاء</button>
  </div>`;
  $('#thint').onclick = () => { if (tas.rev < nW) { tas.rev++; tas.hints++; renderTasmi(); } };
  $('#treveal').onclick = () => { tas.hints += (nW - tas.rev) > 0 ? 1 : 0; tas.rev = nW; renderTasmi(); };
  $('#tretry').onclick = () => { tas.rev = 0; renderTasmi(); };
  $('#tok').onclick = () => { tas.done++; if (tas.cur >= tas.to) tas.st = 'end'; else { tas.cur++; tas.rev = 0; } renderTasmi(); };
  $('#tquit').onclick = () => { tas.st = 'setup'; renderTasmi(); };
}

/* ---------- أدعية وأذكار (حصن المسلم) ---------- */
let duaUI = { q: '', tab: 'all', open: null };
function duaFavs() { S.duaFav = S.duaFav || []; return S.duaFav; }
function renderDua() {
  topbar('أدعية وأذكار', 'حصن المسلم، يعمل بدون إنترنت', () => { if (duaUI.open != null) { duaUI.open = null; renderDua(); } else go('tools'); });
  const v = $('#view');
  const H = window.HISN || [];
  if (duaUI.open != null) {
    const ch = H.find(c => c[0] === duaUI.open);
    if (!ch) { duaUI.open = null; return renderDua(); }
    const fav = duaFavs().includes(ch[0]);
    v.innerHTML = `<div style="padding:14px;display:flex;flex-direction:column;gap:10px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b style="font-size:16px;color:var(--ink)">${fEsc(ch[1])}</b>
        <button id="dfav" style="${F_BTN2};padding:8px 14px">${fav ? '★ في المفضلة' : '☆ للمفضلة'}</button></div>
      ${ch[2].map((it, i) => `<div style="${F_CARD};padding:14px 16px">
        <div style="font-family:'AmiriQuran','Amiri',serif;font-size:19px;line-height:2.2;color:var(--ink)">${fEsc(it[0])}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px">
          ${it[1] > 1 ? `<span style="font-size:12px;color:var(--gold);background:var(--sel);border-radius:999px;padding:3px 10px">تُقال ${ar(it[1])} مرات</span>` : '<span></span>'}
          <button data-dsh="${i}" style="${F_BTN2};padding:6px 12px;font-size:12px">مشاركة</button></div></div>`).join('')}
      <div style="font-size:11.5px;color:var(--ink2);line-height:1.8">المصدر: حصن المسلم (hisnmuslim.com).</div>
    </div>`;
    $('#dfav').onclick = () => { const f = duaFavs(); const k = f.indexOf(ch[0]); if (k >= 0) f.splice(k, 1); else f.push(ch[0]); save(); renderDua(); };
    v.querySelectorAll('[data-dsh]').forEach(b => b.onclick = () => {
      const txt = ch[1] + '\n' + ch[2][+b.dataset.dsh][0];
      try { if (N && N.share) { N.share(txt); return; } } catch (e) {}
      if (navigator.share) navigator.share({ text: txt }).catch(() => {}); else toast('المشاركة غير متاحة');
    });
    return;
  }
  const qn = fNorm(duaUI.q);
  let list = H.filter(c => duaUI.tab === 'fav' ? duaFavs().includes(c[0]) : true);
  if (qn) list = list.filter(c => fNorm(c[1]).includes(qn) || c[2].some(it => fNorm(it[0]).includes(qn)));
  v.innerHTML = `<div style="padding:14px;display:flex;flex-direction:column;gap:10px">
    <input id="dq" value="${fEsc(duaUI.q)}" placeholder="ابحث في الأدعية والأذكار…" style="${F_INP};border-radius:999px;padding:11px 16px">
    <div style="display:flex;gap:8px"><button data-dt="all" style="flex:1;${duaUI.tab === 'all' ? F_BTN : F_BTN2}">الكل (${ar(H.length)})</button><button data-dt="fav" style="flex:1;${duaUI.tab === 'fav' ? F_BTN : F_BTN2}">المفضلة (${ar(duaFavs().length)})</button></div>
    <div id="dlist" style="display:flex;flex-direction:column;gap:8px">${list.map(c => `<button data-dc="${c[0]}" style="${F_CARD};padding:13px 16px;text-align:right;font-family:inherit;font-size:14.5px;color:var(--ink);display:flex;justify-content:space-between;gap:8px"><span>${fEsc(c[1])}</span>${duaFavs().includes(c[0]) ? '<span style="color:var(--gold)">★</span>' : ''}</button>`).join('') || `<div style="text-align:center;color:var(--ink2);padding:30px 0;font-size:13.5px">${duaUI.tab === 'fav' ? 'لم تضف شيئًا للمفضلة بعد' : 'لا نتائج'}</div>`}</div>
  </div>`;
  const wire = () => { v.querySelectorAll('[data-dc]').forEach(b => b.onclick = () => { duaUI.open = +b.dataset.dc; renderDua(); }); };
  wire();
  v.querySelectorAll('[data-dt]').forEach(b => b.onclick = () => { duaUI.tab = b.dataset.dt; renderDua(); });
  $('#dq').oninput = e => { duaUI.q = e.target.value; const pos = e.target.selectionStart; renderDua(); const el = $('#dq'); el.focus(); try { el.setSelectionRange(pos, pos); } catch (x) {} };
}

/* ---------- موسوعة الأحاديث (بحث شامل) ---------- */
let hq = { q: '', open: null };
function renderHEnc() {
  topbar('موسوعة الأحاديث', 'بحث في الأربعين النووية وحصن المسلم وأبواب الكتب', () => { if (hq.open) { hq.open = null; renderHEnc(); } else go('tools'); });
  const v = $('#view');
  if (hq.open) {
    const o = hq.open;
    v.innerHTML = `<div style="padding:14px;display:flex;flex-direction:column;gap:10px"><b style="color:var(--gold);font-size:13px">${fEsc(o.src)}</b>
      <div style="${F_CARD};padding:16px"><div style="font-family:'AmiriQuran','Amiri',serif;font-size:19px;line-height:2.3;color:var(--ink)">${fEsc(o.text)}</div></div>
      <button id="hsh" style="${F_BTN2}">مشاركة</button></div>`;
    $('#hsh').onclick = () => { const t = o.text + '\n(' + o.src + ')'; try { if (N && N.share) { N.share(t); return; } } catch (e) {} if (navigator.share) navigator.share({ text: t }).catch(() => {}); };
    return;
  }
  v.innerHTML = `<div style="padding:14px;display:flex;flex-direction:column;gap:10px">
    <input id="hq" value="${fEsc(hq.q)}" placeholder="اكتب كلمة، مثل: النية، الصدقة، الصبر…" style="${F_INP};border-radius:999px;padding:11px 16px">
    <div id="hres" style="display:flex;flex-direction:column;gap:8px"></div></div>`;
  const run = () => {
    const qn = fNorm(hq.q).trim();
    const out = $('#hres');
    if (qn.length < 2) { out.innerHTML = `<div style="text-align:center;color:var(--ink2);padding:30px 8px;font-size:13.5px;line-height:1.9">ابحث بكلمتين أو أكثر من حرف. البحث يشمل نصوص الأربعين النووية وكل أدعية حصن المسلم، وعناوين أبواب ${ar(HADITH_BOOKS.length)} كتب من كتب الحديث.</div>`; return; }
    const res = [];
    NAWAWI40_FULL.forEach((h, i) => { const t = fNorm(h[0]); const k = t.indexOf(qn); if (k >= 0) res.push({ src: 'الأربعون النووية، حديث ' + ar(i + 1), text: h[0], at: k, kind: 'n' }); });
    (window.HISN || []).forEach(c => c[2].forEach(it => { const t = fNorm(it[0]); const k = t.indexOf(qn); if (k >= 0) res.push({ src: 'حصن المسلم، ' + c[1], text: it[0], at: k, kind: 'h' }); }));
    HADITH_BOOKS.forEach((b, bi) => b.chapters.forEach(ch => { if (fNorm(ch[1]).includes(qn)) res.push({ src: b.title, text: ch[1], kind: 'b', bi, ch: ch[0] }); }));
    const shownR = res.slice(0, 60);
    out.innerHTML = (res.length ? `<div style="font-size:12px;color:var(--ink2)">${ar(res.length)} نتيجة${res.length > 60 ? ' (أول ٦٠)' : ''}</div>` : '<div style="text-align:center;color:var(--ink2);padding:30px 0;font-size:13.5px">لا نتائج</div>') +
      shownR.map((r, i) => `<button data-hr="${i}" style="${F_CARD};padding:12px 14px;text-align:right;font-family:inherit">
        <div style="font-size:11.5px;color:var(--gold);margin-bottom:4px">${r.kind === 'b' ? 'باب في ' + fEsc(r.src) : fEsc(r.src)}</div>
        <div style="font-size:13.5px;color:var(--ink);line-height:1.9">${fEsc(r.kind === 'b' ? r.text : (r.text.length > 170 ? r.text.slice(Math.max(0, r.at - 40), r.at + 130) + '…' : r.text))}</div></button>`).join('');
    out.querySelectorAll('[data-hr]').forEach(b => b.onclick = () => {
      const r = shownR[+b.dataset.hr];
      if (r.kind === 'b') { S.hbook = HADITH_BOOKS[r.bi].slug; S.hch = r.ch; S.hpage = 0; S.hadithTab = 'books'; save(); go('hadith'); }
      else { hq.open = r; renderHEnc(); }
    });
  };
  $('#hq').oninput = e => { hq.q = e.target.value; run(); };
  run();
}

/* ---------- جزء عمّ للأطفال ---------- */
const KIDS_COL = ['#f19a4a', '#2fb58a', '#e0759c', '#4e8fd4', '#9a86c9', '#e8b44a', '#ee7a5a', '#1aa39a'];
const KIDS_SURAHS = [1, 114, 113, 112, 111, 110, 109, 108, 107, 106, 105, 104, 103, 102, 101, 100, 99, 97, 95, 93];
let kidsUI = { s: null, a: 1 };
function kidsData() { S.kids = S.kids || { done: [] }; return S.kids; }
function renderKids() {
  topbar('جزء عمّ للأطفال', 'تعلّم السور القصيرة بالتكرار والنجوم', () => { if (kidsUI.s) { kidsUI.s = null; renderKids(); } else go('tools'); });
  const v = $('#view');
  const K = kidsData();
  if (!kidsUI.s) {
    v.innerHTML = `<div style="padding:14px;display:flex;flex-direction:column;gap:12px">
      <div style="background:linear-gradient(135deg,#f6b73c,#e8833a);border-radius:20px;padding:16px;color:#fff;text-align:center"><div style="font-size:30px">⭐ ${ar(K.done.length)}</div><div style="font-size:13px;margin-top:4px">نجمة من ${ar(KIDS_SURAHS.length)}، أتقن كل سورة لتحصل على نجمة</div></div>
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px">${KIDS_SURAHS.map((n, i) => { const s = Q.surahs[n - 1]; const c = KIDS_COL[i % KIDS_COL.length]; const d = K.done.includes(n);
        return `<button data-ks="${n}" style="border:none;border-radius:20px;padding:16px 8px;color:#fff;font-family:inherit;background:linear-gradient(135deg,${c},${c}cc);display:flex;flex-direction:column;gap:4px;align-items:center;box-shadow:0 4px 10px ${c}55">
          <span style="font-size:26px;font-family:'AmiriQuran','Amiri',serif">${s.name}</span><span style="font-size:12px;opacity:.95">${ar(s.count)} آيات</span><span style="font-size:20px">${d ? '⭐' : '☆'}</span></button>`; }).join('')}</div>
      <div style="font-size:11.5px;color:var(--ink2);line-height:1.8;text-align:center">للاستماع تُستخدم التلاوة المختارة في التطبيق. الأفضل أن يجلس معه أحد الوالدين.</div></div>`;
    v.querySelectorAll('[data-ks]').forEach(b => b.onclick = () => { kidsUI.s = +b.dataset.ks; kidsUI.a = 1; renderKids(); });
    return;
  }
  const s = Q.surahs[kidsUI.s - 1];
  const ay = s.ayahs[kidsUI.a - 1];
  const txt = fAyah(s.n, kidsUI.a);
  const done = K.done.includes(s.n);
  v.innerHTML = `<div style="padding:14px;display:flex;flex-direction:column;gap:12px">
    <div style="text-align:center;font-family:'AmiriQuran','Amiri',serif;font-size:26px;color:var(--gold)">سورة ${s.name}</div>
    <div style="background:linear-gradient(135deg,#fff7e0,#ffe9bd);border:2px solid #f0c668;border-radius:24px;padding:24px 14px;min-height:150px;display:flex;align-items:center;justify-content:center"><div style="font-family:'AmiriQuran','Amiri',serif;font-size:32px;line-height:2.2;text-align:center;color:#3a2a10">${fEsc(txt)}</div></div>
    <div style="text-align:center;font-size:13px;color:var(--ink2)">الآية ${ar(kidsUI.a)} من ${ar(s.count)}</div>
    <div style="display:flex;gap:10px"><button id="kp" style="${F_BTN2};flex:1;font-size:16px" ${kidsUI.a <= 1 ? 'disabled' : ''}>→ السابقة</button><button id="kn" style="${F_BTN};flex:1;font-size:16px" ${kidsUI.a >= s.count ? 'disabled' : ''}>التالية ←</button></div>
    <button id="klisten" style="${F_BTN2};font-size:15px">🔊 استمع للسورة كاملة</button>
    <button id="kdone" style="${F_BTN};background:linear-gradient(135deg,#f6b73c,#e8833a);font-size:15px">${done ? '⭐ أتقنتها (اضغط للإلغاء)' : '☆ أتقنتُ هذه السورة'}</button>
  </div>`;
  $('#kp').onclick = () => { if (kidsUI.a > 1) { kidsUI.a--; renderKids(); } };
  $('#kn').onclick = () => { if (kidsUI.a < s.count) { kidsUI.a++; renderKids(); } };
  $('#klisten').onclick = () => { try { loadTrack(S.reciter, s.n, true); } catch (e) { toast('تعذّر التشغيل'); } };
  $('#kdone').onclick = () => { const i = K.done.indexOf(s.n); if (i >= 0) K.done.splice(i, 1); else { K.done.push(s.n); toast('أحسنت يا بطل ⭐'); } save(); renderKids(); };
}

/* debug hash hooks */
(function () {
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (h.get('tt') === 'run') { tas = { s: 112, from: 1, to: 4, cur: 2, rev: 2, hints: 1, done: 1, st: 'run', byWord: true }; }
  if (h.get('hqq')) hq.q = h.get('hqq');
  if (h.get('dco')) duaUI.open = +h.get('dco');
  if (h.get('kso')) kidsUI = { s: +h.get('kso'), a: 1 };
  if (h.get('mq') === 'err') { mosq = { st: 'err', list: [], lat: 30.04, lon: 31.23, msg: 'test', gps: true }; }
  if (h.get('mq') === 'ok') { mosq = { st: 'ok', list: [{ name: 'مسجد الفتح', la: 30.05, lo: 31.24, d: 340 }, { name: 'مسجد السيدة زينب', la: 30.03, lo: 31.2, d: 1620 }], lat: 30.04, lon: 31.23, msg: '', gps: true }; }
})();
