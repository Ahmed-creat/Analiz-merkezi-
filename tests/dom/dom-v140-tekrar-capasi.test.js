#!/usr/bin/env node
/* ============================================================
   v140 — TEKRAR TAKVİMİ: ÇAPA MODELİ
   KULLANICI: "Çalışılan günü kaydet, sonra ondan 1, 3, 7, 14, 28
   günlere ekle — işte bu kadar zor mu?"
   ÖNCEKİ İKİ YANLIŞ: (v139 öncesi) Cepeda sıkıştırması basamakları
   aynı güne yığıyordu → "yarın 7. gün tekrarı". (v139) "katı artan"
   yaması 7. günü 4. güne çekti → kullanıcı: "7. gün tekrarı 4. gün
   geliyor". İkisi de kaldırıldı.

   v140 kuralı: ÇAPA = çalışıldığı gün (completedAt yerel günü).
   Tekrarlar çapadan BİREBİR +1, +3, +7, +14, +28. Sıkıştırma yok,
   kaydırma yok; sınav yakınlığı takvimi değiştirmez. Geç yapılan
   tekrar sonraki basamakları kaydırmaz — vadesi geçen basamak
   "vadesi geldi" olarak kalır. Eski takvimler açılışta çapadan
   yeniden yazılır (scheduleCapasiDuzelt, bir kez).

   Çalıştır: node tests/dom/dom-v140-tekrar-capasi.test.js
   ============================================================ */
process.env.TZ = "Europe/Istanbul";

const fs = require("fs");
const path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");

const ROOT = path.join(__dirname, "../..");
const html = fs.readFileSync(path.join(ROOT, "site/index.html"), "utf8");
const bktSrc = fs.readFileSync(path.join(ROOT, "site/bkt-engine.js"), "utf8");
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

let gecen = 0, kalan = 0;
const hatalar = [];
function ok(ad, kosul, ayrinti) {
  if (kosul) { gecen++; console.log("  ✓ " + ad); return true; }
  kalan++; hatalar.push(ad + (ayrinti ? " → " + ayrinti : ""));
  console.log("  ✗ " + ad + (ayrinti ? " → " + ayrinti : ""));
  return false;
}

/* ---------- 1) Motor addDays yerel gün (v139 regresyonu) ---------- */
console.log("\n== 1) Motor addDays yerel gün veriyor ==");
{
  function kes(ad) {
    const bas = bktSrc.indexOf("function " + ad + "(");
    if (bas < 0) throw new Error("bulunamadı: " + ad);
    const ac = bktSrc.indexOf("{", bas);
    let derinlik = 0;
    for (let i = ac; i < bktSrc.length; i++) {
      if (bktSrc[i] === "{") derinlik++;
      else if (bktSrc[i] === "}") { derinlik--; if (!derinlik) return bktSrc.slice(bas, i + 1); }
    }
    throw new Error("kapanmadı: " + ad);
  }
  const fn = new Function(kes("yerelGun") + "\n" + kes("dateValue") + "\n" + kes("addDays") + "\nreturn { addDays: addDays };")();
  ok("addDays(2026-12-22, 0) = 2026-12-22", fn.addDays("2026-12-22", 0) === "2026-12-22", fn.addDays("2026-12-22", 0));
  ok("addDays(2026-12-22, 3) = 2026-12-25", fn.addDays("2026-12-22", 3) === "2026-12-25", fn.addDays("2026-12-22", 3));
  ok("addDays(2026-12-31, 1) = 2027-01-01", fn.addDays("2026-12-31", 1) === "2027-01-01", fn.addDays("2026-12-31", 1));
}

/* ---------- Ortam ---------- */
const dom = new JSDOM(html, {
  url: "https://x/",
  virtualConsole: new VirtualConsole(),
  runScripts: "outside-only"
});
const w = dom.window;
w.eval(blocks[0]);
w.eval(blocks[1] + `
  document.dispatchEvent(new Event("DOMContentLoaded"));
  state.user = { name: "A", grade: "10" };
  state.settings = { okz: {} };
  state.topics = {}; state.questions = []; state.notifications = [];
  state.memory = {}; state.dailyTasks = { study: false, read: false, solve: false, date: null };
  state.exams = []; state.prepTamamlanan = {};
  todayStr = function () { return "2026-12-22"; };
  /* Sınav 14 gün sonra — eski sıkıştırma tam bu durumda bozuluyordu.
     v140'TA TAKVİM SINAVA BAKMAZ: çapa + 1/3/7/14/28 birebir. */
  state.plan = {
    targetDate: null, targetNet: 0,
    schoolExams: [{ id: "bio1", lesson: "Biyoloji", date: "2027-01-05", time: "09:10", topics: [] }],
    examTime: "09:10"
  };
  var __capaTS = new Date(2026, 11, 22, 9, 0, 0).toISOString();   // yerel 22.12 sabahı
  var __senaryo = function () {
    const out = {};
    const K = "Biyoloji > Hücre";
    /* A) Çapa + birebir merdiven */
    state.memory[K] = { lastReview: null, reviewCount: 0, completedAt: __capaTS, step: 0, schedule: {} };
    scheduleReviews(K);
    out.a_schedule = JSON.parse(JSON.stringify(state.memory[K].schedule));
    out.a_nextDay = nextReviewInfo(K) ? nextReviewInfo(K).day : null;

    /* B) Geç yapılan 1. gün tekrarı sonraki basamakları KAYDIRMAZ */
    state.memory[K] = { lastReview: new Date(2027, 0, 1, 9, 0, 0).toISOString(), reviewCount: 1, completedAt: __capaTS, step: 1, schedule: {} };
    scheduleReviews(K);
    out.b_schedule = JSON.parse(JSON.stringify(state.memory[K].schedule));

    /* C) Onarım: v139 yamalı bozuk takvim çapadan yeniden yazılır */
    state.memory[K] = { lastReview: null, reviewCount: 0, completedAt: __capaTS, step: 0,
      schedule: { 1: "2026-12-23", 3: "2026-12-25", 7: "2026-12-26", 14: "2026-12-27", 28: "2026-12-28" } };
    state._v140TekrarCapasi = false;
    scheduleCapasiDuzelt();
    out.c_schedule = JSON.parse(JSON.stringify(state.memory[K].schedule));
    out.c_bayrak = state._v140TekrarCapasi === true;
    const onceki = JSON.stringify(state.memory[K].schedule);
    scheduleCapasiDuzelt();
    out.c_idempotent = JSON.stringify(state.memory[K].schedule) === onceki;

    /* D) Bakım: merdiven bitince son tekrardan 28 gün sonra */
    state.memory[K] = { lastReview: new Date(2027, 0, 19, 9, 0, 0).toISOString(), reviewCount: 5, completedAt: __capaTS, step: 5, schedule: {} };
    scheduleReviews(K);
    out.d_schedule = JSON.parse(JSON.stringify(state.memory[K].schedule));

    /* E) Yerel gün karşılaştırmaları (v139 regresyonları) */
    const ts = new Date(2026, 11, 22, 1, 48, 0).toISOString();
    out.e_yerelGun = yerelGunStr(ts);
    state.topics = { "Biyoloji > Hücre": { step: 4, completedAt: ts } };
    state.memory = { "Biyoloji > Hücre": { completedAt: ts, lastReview: null, schedule: {} } };
    out.e_tamGunOncekiHata = topicLearnedAfter("Biyoloji > Hücre", "2026-12-21");
    window.__out = out;
  };
  try { __senaryo(); } catch (e) { window.__out = { hata: String(e && e.stack || e).slice(0, 400) }; }
`);

const iv = setInterval(() => {
  if (w.__out) {
    clearInterval(iv);
    const o = w.__out;
    if (o.hata) console.log("HATA:", o.hata);
    const TAM = { "1": "2026-12-23", "3": "2026-12-25", "7": "2026-12-29", "14": "2027-01-05", "28": "2027-01-19" };
    console.log("\n== 2) Çapa + birebir 1/3/7/14/28 ==");
    ok("takvim birebir merdiven (sınav yakınken bile)",
      JSON.stringify(o.a_schedule) === JSON.stringify(TAM), JSON.stringify(o.a_schedule));
    ok("sıradaki tekrar 1. gün (yarın)", o.a_nextDay === 1, String(o.a_nextDay));

    console.log("\n== 3) Geç tekrar kaydırmaz ==");
    const KALAN = { "3": "2026-12-25", "7": "2026-12-29", "14": "2027-01-05", "28": "2027-01-19" };
    ok("kalan basamaklar çapaya göre duruyor",
      JSON.stringify(o.b_schedule) === JSON.stringify(KALAN), JSON.stringify(o.b_schedule));

    console.log("\n== 4) Eski bozuk takvim onarıldı ==");
    ok("onarım sonrası birebir merdiven",
      JSON.stringify(o.c_schedule) === JSON.stringify(TAM), JSON.stringify(o.c_schedule));
    ok("onarım bayrağı işlendi + ikinci çağrı no-op",
      o.c_bayrak === true && o.c_idempotent === true, "bayrak=" + o.c_bayrak + " idempotent=" + o.c_idempotent);

    console.log("\n== 5) Bakım basamağı ==");
    ok("son tekrardan 28 gün sonra (2027-02-16)",
      JSON.stringify(o.d_schedule) === JSON.stringify({ "28": "2027-02-16" }), JSON.stringify(o.d_schedule));

    console.log("\n== 6) Yerel gün karşılaştırmaları ==");
    ok("01:48 damgası yerel 2026-12-22", o.e_yerelGun === "2026-12-22", o.e_yerelGun);
    ok("tamamlama öncesi hata 'öğrenildi' sayılıyor", o.e_tamGunOncekiHata === true, String(o.e_tamGunOncekiHata));

    console.log("\n== SONUÇ: " + gecen + " geçti, " + kalan + " kaldı ==");
    hatalar.forEach(h => console.log("  KALAN: " + h));
    w.close();
    process.exit(kalan ? 1 : 0);
  }
}, 100);
setTimeout(() => { console.log("ZAMAN AŞIMI"); w.close(); process.exit(2); }, 60000);
