// Vet dnevnik. Podaci su samo na ovom uređaju (localStorage), ništa se ne šalje.
// Povezana Google tabela se samo čita, kad korisnik dodirne „Ažuriraj”.
"use strict";
const VERSION = "1.1, 31.12.2026.";
const KEY = "vet-dnevnik-v1", BAD = KEY + "-ostecen-";
const empty = () => ({ patients: [], log: [] });
let data = empty(), tab = "danas", openId = null, installEvt = null;
// Oštećen zapis (raw) se ne prepisuje dok se ne odvoji, vidi recover().
let raw = null, loadError = false, storeOff = false, rawTaken = false;
try { raw = localStorage.getItem(KEY); } catch (e) { storeOff = true; }
if (raw) try { data = check(JSON.parse(raw)); } catch (e) { loadError = true; }

const $ = s => document.querySelector(s), app = $("#app"), dlg = $("#dlg"), form = $("#dlg form");
const pad = n => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const now = () => { const d = new Date(); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
const show = d => d.slice(8, 10) + "." + d.slice(5, 7) + ".";
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function check(d) {
  if (!d || !Array.isArray(d.patients) || !Array.isArray(d.log)) throw new Error("format");
  for (const p of d.patients) if (typeof p.name !== "string" || !p.id || !Array.isArray(p.items) || !p.items.every(i => i.id && Array.isArray(i.times)) || !Array.isArray(p.fields) || (p.sheet && !/^[\w-]{20,}$/.test(p.sheet.id))) throw new Error("format");
  return d;
}
function save() {
  if (loadError) return draw();
  try { localStorage.setItem(KEY, JSON.stringify(data)); }
  catch (e) { ask("Upis nije sačuvan. Memorija telefona je puna ili zaključana.", [], null, "U redu"); }
  draw();
}
function el(tag, parent, text, cls) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  parent.append(e); return e;
}
function btn(parent, text, fn, cls) { const b = el("button", parent, text, cls); b.type = "button"; b.onclick = fn; return b; }

// Dijalog: fields = [ključ, natpis, tip, vrednost, obavezno, opcije]
function ask(title, fields, done, ok = "Sačuvaj", extra) {
  form.textContent = ""; el("h2", form, title); const inputs = {};
  for (const [k, label, type, val, req, opts] of fields) {
    const l = el("label", form, label);
    const i = el(type === "area" ? "textarea" : type === "select" ? "select" : "input", l);
    if (type === "select") for (const o of opts) el("option", i, o);
    else if (type !== "area") i.type = type;
    if (type === "number") i.step = "any";
    if (val != null) i.value = val;
    i.required = !!req; inputs[k] = i;
  }
  el("button", form, ok, "main wide").type = "submit";
  if (extra) btn(form, extra[0], extra[1], "wide");
  if (done) btn(form, "Odustani", () => dlg.hidden = true, "wide");
  form.onsubmit = e => {
    e.preventDefault(); const v = {};
    for (const k in inputs) v[k] = inputs[k].value.trim();
    dlg.hidden = true; if (done) done(v);
  };
  dlg.hidden = false;
}

// Veza sa Google tabelom (listovi: Dnevnik, Satnica, Pitanja za doktora)
const sheetId = x => (/\/d\/([\w-]{20,})/.exec(x) || /^([\w-]{20,})$/.exec(x.trim()) || [])[1];
const sheetUrl = id => `https://docs.google.com/spreadsheets/d/${id}/edit`;
function csv(t) {
  const rows = [[]]; let c = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    if (q) { if (x === '"') { if (t[i + 1] === '"') { c += x; i++; } else q = false; } else c += x; }
    else if (x === '"') q = true;
    else if (x === ",") { rows.at(-1).push(c); c = ""; }
    else if (x === "\n") { rows.at(-1).push(c); c = ""; rows.push([]); }
    else if (x !== "\r") c += x;
  }
  rows.at(-1).push(c); return rows.filter(r => r.some(Boolean));
}
// Google za nepostojeći list vraća prvi list, zato se proverava zaglavlje.
async function sheet(id, name, head) {
  const r = await fetch(`https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(name)}`, { credentials: "omit", cache: "no-store" });
  if (!r.ok) throw new Error("http");
  const rows = csv(await r.text());
  if (!rows.length || !head.every((h, i) => (rows[0][i] || "").trim() === h)) throw new Error("list " + name);
  return rows.slice(1);
}
const clock = s => { const m = /(\d{1,2}):(\d{2})/.exec(s || ""); return m ? pad(+m[1]) + ":" + m[2] : ""; };
const isoDate = s => { let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s || ""); if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`; m = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/.exec(s || ""); return m ? `${m[3]}-${pad(m[2])}-${pad(m[1])}` : ""; };
let pulling = false;
async function pull(p) {
  if (pulling) return; pulling = true; draw();
  try {
    const id = p.sheet.id;
    const [log, plan, qs] = await Promise.all([sheet(id, "Dnevnik", ["ID", "Datum", "Sat"]), sheet(id, "Satnica", ["Termin", "Sat", "Šta"]), sheet(id, "Pitanja za doktora", ["Grupa", "Šta"])]);
    const old = new Set(data.log.filter(l => l.src && l.p === p.id).map(l => l.id));
    const fresh = log.map(r => ({ id: "t" + r[0], p: p.id, src: 1, date: isoDate(r[1]), at: clock(r[2]), text: `${r[3]}: ${r[4]}${r[5] ? ` (${r[5]})` : ""}${r[6] ? ". " + r[6] : ""}` })).filter(l => l.date);
    p.sheet = { id, at: now(), date: today(), added: fresh.filter(l => !old.has(l.id)).length, skipped: log.length - fresh.length, plan: plan.filter(r => r[1]).map(r => [clock(r[1]) || r[1], r[2] || "", /^\s*da\s*$/i.test(r[3] || "")]), total: qs.filter(r => r[1]).length, open: qs.filter(r => r[1] && !(r[4] || "").trim()).length };
    data.log = data.log.filter(l => !(l.src && l.p === p.id)).concat(fresh);
    pulling = false; save();
  } catch (e) {
    pulling = false; draw();
    ask("Podaci nisu povučeni. Proverite internet, da li je tabela podeljena preko linka i da li su listovi preimenovani. Stari podaci su ostali.", [], null, "U redu");
  }
}
function link(id, name) {
  const p = data.patients.find(x => x.sheet?.id === id) || { id: uid(), name, info: "", note: "", items: [], fields: [], sheet: { id } };
  if (!data.patients.includes(p)) data.patients.push(p);
  tab = "pacijenti"; openId = p.id; save(); pull(p);
}
function linkSheet() {
  ask("Poveži sa Google tabelom", [["name", "Ime pacijenta", "text", "", true], ["url", "Link tabele", "text", "", true]], v => {
    const id = sheetId(v.url); if (!id) return ask("Ovo nije link Google tabele.", [], linkSheet, "Pokušaj ponovo");
    link(id, v.name);
  }, "Poveži");
}
function drawSheet(p) {
  const s = p.sheet, c = el("div", app, null, "card"); el("b", c, "Podaci vlasnika iz Google tabele");
  el("small", c, s.at ? `Ažurirano ${show(s.date)} u ${s.at}, novih upisa: ${s.added}` + (s.skipped ? `. Bez ispravnog datuma, nije prikazano: ${s.skipped}` : "") : "Još nije povučeno.");
  btn(c, pulling ? "Povlačim…" : "Ažuriraj", () => pull(p), "main wide").disabled = pulling;
  if (!s.plan) return;
  el("h2", c, "Satnica");
  for (const [t, what, ok] of s.plan) { const d = el("div", el("div", c, null, "item")); el("b", d, t); el("div", d, what); el("small", d, ok ? "✓ potvrdio doktor" : "predlog"); }
  el("p", c, `Pitanja bez odgovora: ${s.open} od ${s.total}. Odgovori se upisuju u tabelu.`);
  btn(c, "Otvori tabelu", () => window.open(sheetUrl(s.id), "_blank", "noopener"), "wide");
}

const active = (i, d) => (!i.from || i.from <= d) && (!i.to || i.to >= d);
// Kad se sati promene posle upisa, tog dana ostaju stari sati (hold), da se ista doza ne traži ponovo.
const timesOf = (i, d) => i.hold?.date === d ? i.hold.times : i.times;
const given = (i, t, d) => data.log.find(l => l.item === i.id && l.slot === t && l.date === d);
const named = (l, i) => l.item === i.id || l.text === "Dato: " + i.name || l.text.startsWith("Dato: " + i.name + ", ");
const givenToday = (p, i) => data.log.filter(l => l.p === p.id && l.slot && l.date === today() && named(l, i)).sort((a, b) => a.at.localeCompare(b.at));
// Isti lek upisan danas pod terminom koji više ne postoji (izmenjen ili obrisan pa ponovo dodat)
const stray = (p, i) => givenToday(p, i).filter(l => !p.items.some(x => x.id === l.item && active(x, today()) && timesOf(x, today()).includes(l.slot)));
function give(p, i, t, sure) {
  if (given(i, t, today())) return;
  const s = stray(p, i);
  if (s.length && !sure) return ask(`${i.name} je danas već dat u ${s.map(l => l.at).join(", ")}, po starom terminu. Upisati još jedno davanje?`, [], () => give(p, i, t, true), "Da, dat je još jednom");
  data.log.push({ id: uid(), p: p.id, item: i.id, slot: t, date: today(), at: now(), text: "Dato: " + i.name + (i.dose ? ", " + i.dose : "") });
  save();
}
function removeLog(l) { ask("Obrisati upis: " + l.text + "?", [], () => { data.log = data.log.filter(x => x.id !== l.id); save(); }, "Obriši"); }

function drawToday() {
  el("h1", app, "Danas, " + show(today()));
  const rows = [];
  for (const p of data.patients) for (const i of p.items) if (active(i, today())) for (const t of timesOf(i, today())) rows.push({ p, i, t, done: given(i, t, today()) });
  for (const l of data.log) if (l.slot && l.date === today() && !rows.some(r => r.done === l)) { const p = data.patients.find(x => x.id === l.p); if (p) rows.push({ p, i: { id: l.item, name: l.text.replace(/^Dato: /, "") }, t: l.slot, done: l }); }
  rows.sort((a, b) => a.t.localeCompare(b.t));
  if (!data.patients.length) {
    const c = el("div", app, null, "card"); el("p", c, "Dodajte pacijenta, pa mu upišite terapiju i šta želite da pratite.");
    btn(c, "Dodaj pacijenta", editPatient, "main wide"); return;
  }
  if (!rows.length) el("p", app, "Za danas nema upisane terapije.");
  else if (rows.every(r => r.done)) el("p", app, "Danas je sve dato ✓");
  for (const r of rows) {
    const late = !r.done && r.t < now();
    const c = el("div", app, null, "card" + (late ? " late" : "")), row = el("div", c, null, "item"), d = el("div", row);
    el("b", d, `${r.t} · ${r.p.name}`); el("div", d, r.done ? r.done.text.replace(/^Dato: /, "") : r.i.name + (r.i.dose ? ", " + r.i.dose : ""));
    const before = r.done ? [] : givenToday(r.p, r.i);
    if (before.length) el("small", d, "Danas već dato u " + before.map(l => l.at).join(", "));
    if (r.i.note) el("small", d, r.i.note);
    el("small", d, r.done ? "✓ dato u " + r.done.at : late ? "kasni" : "čeka");
    r.done ? btn(row, "Poništi", () => removeLog(r.done)) : btn(row, "Dato", () => give(r.p, r.i, r.t), "main");
  }
}

function editPatient(p) {
  const old = p && p.id ? p : null;
  ask(old ? "Izmeni pacijenta" : "Novi pacijent", [["name", "Ime", "text", old?.name, true], ["info", "Vrsta, težina, vlasnik (po želji)", "text", old?.info], ["note", "Napomena", "area", old?.note]], v => {
    if (old) Object.assign(old, v); else { const n = { id: uid(), ...v, items: [], fields: [] }; data.patients.push(n); openId = n.id; tab = "pacijenti"; }
    save();
  }, "Sačuvaj", old && ["Obriši pacijenta", () => ask(`Obrisati pacijenta ${old.name} i sve njegove upise?`, [], () => {
    data.patients = data.patients.filter(x => x !== old); data.log = data.log.filter(l => l.p !== old.id); openId = null; save();
  }, "Obriši")]);
}
function editItem(p, i, typed) {
  const s = typed || i;
  ask(i ? "Izmeni terapiju" : "Nova terapija", [["name", "Lek ili postupak", "text", s?.name, true], ["dose", "Doza", "text", s?.dose], ["times", "Sati, odvojeni zarezom (npr. 08:00, 20:00)", "text", s?.times.join(", "), true],
    ["from", "Od", "date", s?.from], ["to", "Do", "date", s?.to], ["note", "Napomena", "text", s?.note]], v => {
    const raw = v.times.split(/[,;\s]+/).filter(Boolean), times = [];
    for (const x of raw) { const m = /^(\d{1,2})(?:[:.](\d{2}))?h?$/.exec(x); if (!m || +m[1] > 23 || +(m[2] || 0) > 59) return ask(`Sat „${x}” nije ispravan. Primer: 08:00, 20:00`, [], () => editItem(p, i, { ...v, times: raw }), "Ispravi"); times.push(pad(+m[1]) + ":" + (m[2] || "00")); }
    v.times = [...new Set(times)].sort();
    if (!i) { p.items.push({ id: uid(), ...v }); return save(); }
    const d = today(), logged = data.log.some(l => l.item === i.id && l.slot && l.date === d), old = timesOf(i, d);
    if (!logged) delete i.hold; else if (v.times.join() !== old.join()) i.hold = { date: d, times: old }; else delete i.hold;
    Object.assign(i, v); save();
    if (i.hold) ask(`Novi sati važe od sutra, jer je ${i.name} danas već upisan. Danas ostaje: ${i.hold.times.join(", ")}.`, [], null, "U redu");
  }, "Sačuvaj", i && ["Obriši terapiju", () => ask(`Obrisati ${i.name}? Stari upisi ostaju u istoriji.`, [], () => { p.items = p.items.filter(x => x !== i); save(); }, "Obriši")]);
}
function editField(p) {
  ask("Šta još pratite?", [["name", "Naziv (npr. temperatura, apetit, stolica)", "text", "", true], ["type", "Vrsta", "select", "Broj", true, ["Broj", "Izbor", "Tekst"]], ["extra", "Jedinica za broj ili izbori odvojeni zarezom", "text"]], v => {
    p.fields.push({ id: uid(), ...v }); save();
  });
}
function record(p, f) {
  const opts = f.extra.split(",").map(s => s.trim()).filter(Boolean), pick = f.type === "Izbor" && opts.length;
  ask(f.name, [["v", f.type === "Broj" && f.extra ? f.extra : "Vrednost", pick ? "select" : f.type === "Broj" ? "number" : "text", null, true, opts]], v => {
    data.log.push({ id: uid(), p: p.id, date: today(), at: now(), text: `${f.name}: ${v.v}${f.type === "Broj" && f.extra ? " " + f.extra : ""}` }); save();
  }, "Upiši", ["Ne prati više", () => ask(`Ukloniti „${f.name}”? Stari upisi ostaju.`, [], () => { p.fields = p.fields.filter(x => x !== f); save(); }, "Ukloni")]);
}
function drawPatients() {
  const p = data.patients.find(x => x.id === openId);
  if (!p) {
    el("h1", app, "Pacijenti");
    for (const x of data.patients) { const row = el("div", el("div", app, null, "card"), null, "item"), d = el("div", row); el("b", d, x.name); if (x.info) el("small", d, x.info); btn(row, "Otvori", () => { openId = x.id; draw(); }); }
    btn(app, "Dodaj pacijenta", editPatient, "main wide"); btn(app, "Poveži sa Google tabelom", linkSheet, "wide"); return;
  }
  btn(app, "‹ Svi pacijenti", () => { openId = null; draw(); });
  el("h1", app, p.name); if (p.info) el("small", app, p.info); if (p.note) el("p", app, p.note);
  btn(app, "Izmeni pacijenta", () => editPatient(p));
  if (p.sheet) drawSheet(p);
  el("h2", app, p.sheet ? "Moja terapija za ovog pacijenta" : "Terapija"); let c = el("div", app, null, "card");
  for (const i of p.items) { const row = el("div", c, null, "item"), d = el("div", row); el("b", d, i.name + (i.dose ? ", " + i.dose : "")); el("small", d, i.times.join(", ") + (i.hold?.date === today() ? ` od sutra, danas ${i.hold.times.join(", ")}` : "") + (i.from ? ` · od ${show(i.from)}` : "") + (i.to ? ` · do ${show(i.to)}` : "")); btn(row, "Izmeni", () => editItem(p, i)); }
  btn(c, "Dodaj terapiju", () => editItem(p), "wide");
  el("h2", app, "Praćenje"); c = el("div", app, null, "card");
  for (const f of p.fields) { const row = el("div", c, null, "item"); el("div", row, f.name); btn(row, "Upiši", () => record(p, f)); }
  btn(c, "Dodaj šta se prati", () => editField(p), "wide");
  btn(c, "Upiši belešku", () => ask("Beleška", [["v", "Tekst", "area", "", true]], v => { data.log.push({ id: uid(), p: p.id, date: today(), at: now(), text: v.v }); save(); }, "Upiši"), "wide");
  el("h2", app, "Istorija"); c = el("div", app, null, "card");
  const log = data.log.filter(l => l.p === p.id).sort((a, b) => (b.date + b.at).localeCompare(a.date + a.at));
  if (!log.length) el("div", c, "Još nema upisa.");
  for (const l of log.slice(0, 100)) { const row = el("div", c, null, "item"), d = el("div", row); el("small", d, `${show(l.date)} u ${l.at}`); el("div", d, l.text); if (l.src) el("small", d, "iz tabele"); else btn(row, "Obriši", () => removeLog(l)); }
  if (log.length > 100) el("small", c, `Prikazano 100 od ${log.length}. Svi su u rezervnoj kopiji.`);
}

function download(name, text) { const u = URL.createObjectURL(new Blob([text], { type: "application/json" })), a = document.createElement("a"); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
function restoreBtn(parent, done, cls) {
  const f = el("input", parent); f.type = "file"; f.accept = ".json,application/json"; f.hidden = true;
  f.onchange = async () => { try { const d = check(JSON.parse(await f.files[0].text())); ask(`Kopija ima ${d.patients.length} pacijenata i ${d.log.length} upisa. Zameniti sve sadašnje podatke?`, [], () => done(d), "Zameni"); } catch (e) { ask("Ovaj fajl nije kopija Vet dnevnika. Ništa nije promenjeno.", [], null, "U redu"); } f.value = ""; };
  btn(parent, "Vrati iz kopije", () => f.click(), cls);
}
function badKeys() { try { return Object.keys(localStorage).filter(k => k.startsWith(BAD)).sort(); } catch (e) { return []; } }

// Oštećen zapis: prvo se odvoji pod drugim imenom, pa se tek onda čuvaju novi podaci.
function recover(next) {
  let kept = false; const k = BAD + Date.now();
  try { localStorage.setItem(k, raw); kept = localStorage.getItem(k) === raw; } catch (e) {}
  if (!kept && !rawTaken) return ask("Nema mesta da se oštećeni zapis odvoji. Prvo ga preuzmite kao fajl, pa pokušajte ponovo.", [], null, "U redu");
  loadError = false; data = next; openId = null; save(); openLink();
}
function drawBroken() {
  el("h1", app, "Podaci nisu pročitani"); const c = el("div", app, null, "card late");
  el("p", c, "Zapis na ovom telefonu je oštećen. Nije izbrisan i ništa ga neće prepisati dok ne izaberete šta dalje. Do tada upis nije moguć.");
  restoreBtn(c, recover, "main wide");
  btn(c, "Preuzmi oštećeni zapis", () => { download(`vet-dnevnik-ostecen-${today()}.txt`, raw); rawTaken = true; }, "wide");
  btn(c, "Počni bez starih podataka", () => ask("Početi sa praznom aplikacijom? Oštećeni zapis ostaje odvojen i može da se preuzme na strani Podaci.", [], () => recover(empty()), "Počni prazno"), "wide");
}

function drawData() {
  el("h1", app, "Podaci"); let c = el("div", app, null, "card");
  el("p", c, "Sve što upišete u ovu aplikaciju ostaje samo na ovom telefonu. Ako obrišete podatke pregledača ili promenite telefon, nestaje, zato povremeno sačuvajte kopiju.");
  btn(c, "Sačuvaj rezervnu kopiju", () => download(`vet-dnevnik-${today()}.json`, JSON.stringify(data, null, 1)), "main wide");
  restoreBtn(c, d => { data = d; openId = null; save(); }, "wide");
  for (const k of badKeys()) { const t = new Date(+k.slice(BAD.length)); btn(c, `Preuzmi oštećeni zapis od ${pad(t.getDate())}.${pad(t.getMonth() + 1)}.`, () => download(`vet-dnevnik-ostecen-${k.slice(BAD.length)}.txt`, localStorage.getItem(k) || ""), "wide"); }
  c = el("div", app, null, "card"); el("b", c, "Instalacija");
  if (matchMedia("(display-mode: standalone)").matches) el("p", c, "Aplikacija je instalirana ✓");
  else if (installEvt) btn(c, "Instaliraj na telefon", async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; draw(); }, "main wide");
  else el("p", c, "Android: u Chrome meniju ⋮ izaberite „Dodaj na početni ekran”. iPhone: u Safariju dugme za deljenje, pa „Dodaj na početni ekran”.");
  el("small", app, "Aplikacija ne zvoni i ne šalje podsetnike. Verzija " + VERSION);
}

function draw() {
  app.textContent = "";
  if (storeOff) el("div", app, "Memorija pregledača nije dostupna. Upisi se neće sačuvati.", "card late");
  loadError ? drawBroken() : ({ danas: drawToday, pacijenti: drawPatients, podaci: drawData })[tab]();
  for (const b of document.querySelectorAll("nav button")) b.dataset.t === tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current");
}
for (const b of document.querySelectorAll("nav button")) b.onclick = () => { tab = b.dataset.t; openId = null; draw(); scrollTo(0, 0); };
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; if (tab === "podaci") draw(); });
addEventListener("storage", e => { if (e.key === KEY && e.newValue) { try { data = check(JSON.parse(e.newValue)); loadError = false; draw(); } catch (x) {} } });
setInterval(() => { if (dlg.hidden && tab === "danas") draw(); }, 60000);
navigator.storage?.persist?.();
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js");
draw();
// Lični link: .../#tabela=ID&ime=Ime (deo posle # ne stiže do servera)
function openLink() {
  if (loadError) return;
  const h = new URLSearchParams(location.hash.slice(1)), id = sheetId(h.get("tabela") || "");
  if (!id) return;
  history.replaceState(null, "", location.pathname);
  const name = (h.get("ime") || "Pacijent").slice(0, 60);
  ask(`Povezati pacijenta „${name}” sa Google tabelom vlasnika?`, [], () => link(id, name), "Poveži");
}
openLink();
