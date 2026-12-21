#!/usr/bin/env node
/* ============================================================
   v139 — TEKRAR TAKVİMİ SAÇMALIĞI + TARİH SINIFI DENETİMİ

   KULLANICI: "Konuyu şimdi çalıştım, yarın 1. ve 7. gün tekrarı,
   sonraki gün 14. gün tekrarı var — nasıl oluyor bu?"

   ÖLÇÜLEN KÖK NEDEN (canlı kayıt):
   scheduleReviews, sınav yakınsa Cepeda oranıyla basamakları
   sıkıştırıyordu: effDay = round(gün × iv/14). Sınav 14 gün uzaktayken
   iv=2 → 1→+1, 7→+1, 14→+2, 3→+3, 28→+4. Yani aynı güne iki basamak
   yığılıyor, 3. gün 7. günden SONRA sırada geliyordu.
   Canlı schedule: {1:23.12, 3:25.12, 7:23.12, 14:24.12, 28:26.12}

   Düzeltme: sıkışmış günler katı artan (her basamak bir öncekinden en
   az 1 gün sonra, kendi gününden geç değil) + eski kayıtlar için bir
   kez çalışan onarım (scheduleTakvimDuzelt).

   Aynı denetimde bulunan tarih sınıfı hataları:
   - bkt-engine addDays: toISOString dilimi UTC günü veriyordu;
     Türkiye'de (UTC+3) addDays(x,0) = x-1 dönüyordu.
   - index.html: completedAt/lastReview karşılaştırmaları UTC
     dilimiyle yerel günü karıştırıyordu (gece 00:00–03:00 arası
     "dün" sayılıyordu). yerelGunStr() ile yerel güne çevrildi.

   Çalıştır: TZ=Europe/Istanbul node tests/dom/dom-v139-tekrar-takvimi.test.js
   (dosya başında süreç saat dilimi İstanbul'a alınır; UTC dilimi
   hatası yalnız UTC+ saat diliminde görünür.)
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

/* ---------- 1) bkt addDays: İstanbul saatinde yerel gün ---------- */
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
  const kod = kes("yerelGun") + "\n" + kes("dateValue") + "\n" + kes("addDays");
  const fn = new Function(kod + "\nreturn { addDays: addDays, yerelGun: yerelGun };")();
  ok("addDays(2026-12-22, 0) = 2026-12-22", fn.addDays("2026-12-22", 0) === "2026-12-22", fn.addDays("2026-12-22", 0));
  ok("addDays(2026-12-22, 3) = 2026-12-25", fn.addDays("2026-12-22", 3) === "2026-12-25", fn.addDays("2026-12-22", 3));
  ok("addDays(2026-12-31, 1) = 2027-01-01", fn.addDays("2026-12-31", 1) === "2027-01-01", fn.addDays("2026-12-31", 1));
  ok("addDays(2026-12-22, 28) = 2027-01-19", fn.addDays("2026-12-22", 28) === "2027-01-19", fn.addDays("2026-12-22", 28));
}

/* ---------- Ortam: gerçek sayfa + senaryo ---------- */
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
  /* Sınav 14 gün sonra → iv = round(14 × 0.15) = 2 (bildirilen senaryo) */
  todayStr = function () { return "2026-12-22"; };
  state.plan = {
    targetDate: null, targetNet: 0,
    schoolExams: [{ id: "bio1", lesson: "Biyoloji", date: "2027-01-05", time: "09:10", topics: [] }],
    examTime: "09:10"
  };
  var __yerelBugun = function () { return toDayStr(new Date()); };
  var __ofsetler = function (mem) {
    const baz = parseDay(__yerelBugun()).getTime();
    return Object.keys(mem.schedule).map(Number).sort((x, y) => x - y)
      .map(g => Math.round((parseDay(mem.schedule[g]).getTime() - baz) / 86400000));
  };
  var __gunEkle = function (n) { const d = new Date(); d.setDate(d.getDate() + n); return toDayStr(d); };

  var __senaryo = function () {
    const out = {};
    const K = "Biyoloji > Hücre";
    /* A) Sıkıştırmalı yeni takvim katı artan ve çakışmasız */
    state.memory[K] = { lastReview: null, reviewCount: 0, completedAt: new Date().toISOString(), step: 0, schedule: {} };
    scheduleReviews(K);
    out.a_ofsetler = __ofsetler(state.memory[K]);
    out.a_anahtarlar = Object.keys(state.memory[K].schedule).map(Number).sort((x, y) => x - y);

    /* B) Bozuk eski kayıt onarımı (canlıdaki biçimin aynısı: +1,+3,+1,+2,+4) */
    const K2 = "Coğrafya > 3.2 İklim";
    state.memory[K2] = { lastReview: null, reviewCount: 0, completedAt: new Date().toISOString(), step: 0,
      schedule: { 1: __gunEkle(1), 3: __gunEkle(3), 7: __gunEkle(1), 14: __gunEkle(2), 28: __gunEkle(4) } };
    state._v139TekrarDuzeltme = false;
    scheduleTakvimDuzelt();
    out.b_ofsetler = __ofsetler(state.memory[K2]);
    out.b_bayrak = state._v139TekrarDuzeltme === true;
    /* ikinci çağrı bayrak yüzünden no-op olmalı (tarihler kaymaz) */
    const onceki = JSON.stringify(state.memory[K2].schedule);
    scheduleTakvimDuzelt();
    out.b_idempotent = JSON.stringify(state.memory[K2].schedule) === onceki;

    /* C) Sınav yokken saf merdiven yine 1,3,7,14,28 */
    state.plan.schoolExams = [];
    state.memory[K] = { lastReview: null, reviewCount: 0, completedAt: new Date().toISOString(), step: 0, schedule: {} };
    scheduleReviews(K);
    out.c_ofsetler = __ofsetler(state.memory[K]);

    /* D) Yerel gün: 22.12 01:48'de tamamlanan iş 22.12 sayılır */
    const ts = new Date(2026, 11, 22, 1, 48, 0).toISOString();
    out.d_yerelGun = yerelGunStr(ts);
    state.topics = { "Biyoloji > Hücre": { step: 4, completedAt: ts } };
    state.memory = { "Biyoloji > Hücre": { completedAt: ts, lastReview: null, schedule: {} } };
    out.d_tamGunOncekiHata = topicLearnedAfter("Biyoloji > Hücre", "2026-12-21");
    out.d_bugunCalisma = bugunCalismaVarMi();
    window.__out = out;
  };
  try { __senaryo(); } catch (e) { window.__out = { hata: String(e && e.stack || e).slice(0, 400) }; }
`);

const iv = setInterval(() => {
  if (w.__out) {
    clearInterval(iv);
    const o = w.__out;
    if (o.hata) console.log("HATA:", o.hata);
    console.log("\n== 2) Sıkışmış takvim katı artan ==");
    ok("basamak anahtarları 1,3,7,14,28", JSON.stringify(o.a_anahtarlar) === "[1,3,7,14,28]", JSON.stringify(o.a_anahtarlar));
    ok("ofsetler katı artan 1,3,4,5,6 (çakışma yok)", JSON.stringify(o.a_ofsetler) === "[1,3,4,5,6]", JSON.stringify(o.a_ofsetler));

    console.log("\n== 3) Eski bozuk kayıt onarıldı ==");
    ok("onarım sonrası ofsetler 1,3,4,5,6", JSON.stringify(o.b_ofsetler) === "[1,3,4,5,6]", JSON.stringify(o.b_ofsetler));
    ok("onarım bayrağı işlendi", o.b_bayrak === true);
    ok("ikinci çağrı tarihleri kaydırmıyor", o.b_idempotent === true);

    console.log("\n== 4) Sınavsız saf merdiven bozulmadı ==");
    ok("ofsetler 1,3,7,14,28", JSON.stringify(o.c_ofsetler) === "[1,3,7,14,28]", JSON.stringify(o.c_ofsetler));

    console.log("\n== 5) Yerel gün karşılaştırmaları ==");
    ok("01:48 damgası yerel 2026-12-22", o.d_yerelGun === "2026-12-22", o.d_yerelGun);
    ok("tamamlama öncesi hata 'öğrenildi' sayılıyor", o.d_tamGunOncekiHata === true, String(o.d_tamGunOncekiHata));
    ok("bugün çalışma var (yerel günle)", o.d_bugunCalisma === true, String(o.d_bugunCalisma));

    console.log("\n== SONUÇ: " + gecen + " geçti, " + kalan + " kaldı ==");
    hatalar.forEach(h => console.log("  KALAN: " + h));
    w.close();
    process.exit(kalan ? 1 : 0);
  }
}, 100);
setTimeout(() => { console.log("ZAMAN AŞIMI"); w.close(); process.exit(2); }, 60000);
