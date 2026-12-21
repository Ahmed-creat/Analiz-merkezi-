/* ============================================================
   v135 — DENEME GÜNÜ GEÇİNCE "0 GÜN" KİLİDİ KALKIYOR
   tests/dom/dom-v135-gecen-deneme.test.js
   ------------------------------------------------------------
   KULLANICI (21 Aralık 2026):
     "Bu planlama cok sorunlu. Mesela deneme gunu gecince ne oluyor?
      Ve ben bugun cografya calismak istiyorum ama bana 'Sınava 0 gün
      kaldı: yeni konu başlatma kilitli; mevcut konularını tekrar et'
      diyor, calismami engelliyor. Oysa Coğrafya Sınavı 12.01.2027 ·
      21 gün kaldı ... Hazırlık: 3 oturum · 29.12.2026 → 09.01.2027."
   ÖLÇÜLEN GERÇEK (repro, düzeltmeden önce):
     • bugün 21.12.2026, deneme hedefi 20.12.2026 (GEÇTİ)
     • daysLeftToExam() = 0  (Math.max(0, fark) keneti)
     • currentRegime() = "< 7 Gün (Son Hafta)"
     • Bilgi Bankası bandı: "Sınava 0 gün kaldı: yeni konu kilitli" VAR
     • Coğrafya hazırlığı: 29.12 / 03.01 / 09.01 (kod 14 gün diyordu,
       yorum 21 gün diyordu — uyumsuzluk)
   KÖK NEDEN: daysLeftToExam() yalnız ana deneme hedefine bakıp geçmiş
   tarihi 0'a kenetliyordu; okul sınavları hiç hesaba katılmıyordu.
   ÇÖZÜM:
     • siradakiSinav(): geçmemiş en yakın sınav (deneme ya da okul).
       Hepsi geçmişse null → kilit yok, son-hafta rejimi yok.
     • daysLeftToExam() bu değere bakar (tüm çağıranlar düzeldi).
     • İvme Ölçer geçmiş hedefe tempo hesaplamaz (null döner).
     • Geri sayım sıradaki sınava sayar; bant sınav adını söyler.
     • Okul hazırlık penceresi 14 → 21 gün (yorum/test ile aynı);
       pin anahtarına "/p21" parçası eklendi ki eski günler yeni
       hesaba yapışıp kalmasın (v134 kuralı korunur).
   ============================================================ */
"use strict";
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");

const KOK = path.join(__dirname, "..", "..");
const html = fs.readFileSync(path.join(KOK, "site/index.html"), "utf8");

const dom = new JSDOM(html, { url: "https://analiz-merkezi.vercel.app/", virtualConsole: new VirtualConsole(), runScripts: "outside-only" });
const { window } = dom;
const bloklar = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
window.eval(bloklar[0]);
window.eval(bloklar[1] + `
;window.__v135 = {
  kur: function (hedef, okulExams) {
    state.user = { name: "A", grade: "10" };
    state.settings = { okz: {} };
    state.topics = {}; state.questions = []; state.notifications = [];
    state.memory = {}; state.dailyTasks = { study: false, read: false, solve: false, date: null };
    state.exams = [{ date: "2026-12-13", lessons: { "Matematik": { d: 30, w: 5, e: 5 } }, errorLogs: [] }];
    state.plan = { targetDate: hedef, targetNet: 95, schoolExams: okulExams || [], examTime: "09:10" };
    try { localStorage.removeItem("am_hazirlik_sabit_v1"); } catch (e) {}
  },
  gun: function (bugun) {
    todayStr = function () { return bugun; };
    const y = (typeof siradakiSinav === "function") ? siradakiSinav() : null;
    return {
      dl: (typeof daysLeftToExam === "function") ? daysLeftToExam() : "yok",
      siradaki: y ? { gun: y.gun, ad: y.ad, kaynak: y.kaynak, tarih: y.tarih } : null,
      rejim: (currentRegime() || {}).label || null
    };
  },
  bant: function () {
    const c = document.createElement("div");
    document.body.appendChild(c);
    renderKnowledge(c);
    return c.innerHTML;
  },
  konuBaslat: function (key) {
    state.topics[key] = { step: 0, completedAt: null };
    completeStep(key, 0);
    return state.topics[key] && state.topics[key].step;
  },
  hazirlikOkul: function () {
    return hazirlikPlani().filter(x => x.kaynak === "okul")
      .map(x => x.date).sort();
  },
  hazirlikDenemeSay: function () {
    return hazirlikPlani().filter(x => x.kaynak === "deneme").length;
  },
  momentum: function () {
    const m = (typeof weeklyMomentum === "function") ? weeklyMomentum() : null;
    return m ? { weekly: m.weekly, kalanGun: m.kalanGun } : null;
  },
  seriVar: function () {
    try { return examStats().series.length; } catch (e) { return -1; }
  },
  geriSayim: function () {
    const c = document.createElement("div");
    document.body.appendChild(c);
    renderPlanning(c);
    const m = /data-countdown="([^"]+)"/.exec(c.innerHTML);
    return m ? m[1] : "";
  },
  pin: function () {
    try { return JSON.parse(localStorage.getItem("am_hazirlik_sabit_v1") || "{}"); } catch (e) { return {}; }
  }
};`);

let gecen = 0, kalan = 0;
const hatalar = [];
const ok = (ad, kosul, ek) => {
  if (kosul) { gecen++; console.log("  ✓ " + ad); return true; }
  kalan++; hatalar.push(ad + (ek !== undefined ? " → " + ek : ""));
  console.log("  ✗ " + ad + (ek !== undefined ? " → " + ek : ""));
  return false;
};

const COG_KONULAR = [
  "Coğrafya > 3.1 Tektonik Süreçler",
  "Coğrafya > 3.2 İklim ve Kayaç Yapısının Etkisi",
  "Coğrafya > 3.3 Aşınma ve Biriktirme",
  "Coğrafya > 3.4 Yeryüzü Şekilleri Gözlemi",
  "Coğrafya > 3.5 Beşerî Faaliyetler",
  "Coğrafya > 4.1 Yerleşmelerin Kuruluşu",
  "Coğrafya > 4.2 Yerleşmelerin Fonksiyonları"
];
const cog = { id: "cog1", lesson: "Coğrafya", date: "2027-01-12", time: "09:10", topics: COG_KONULAR.slice() };

try {
  /* ============ 1) KULLANICININ SENARYOSU ============ */
  console.log("== 1) Deneme geçti, Coğrafya 22 gün ötede: kilit YOK ==");
  {
    window.__v135.kur("2026-12-20", [JSON.parse(JSON.stringify(cog))]);
    const g = window.__v135.gun("2026-12-21");
    ok("kalan gün 22 (geçmiş denemeye 0 değil)", g.dl === 22, g.dl);
    ok("sıradaki sınav Coğrafya (okul)", !!g.siradaki && g.siradaki.ad === "Coğrafya" && g.siradaki.kaynak === "okul",
      JSON.stringify(g.siradaki));
    ok("rejim son hafta değil", !!g.rejim && g.rejim.indexOf("< 7") !== 0, g.rejim);
    ok("Bilgi Bankası kilit bandı YOK",
      window.__v135.bant().indexOf("yeni konu başlatma kilitli") < 0);
    ok("Coğrafya konusu bugün başlatılabiliyor (adım 1)",
      window.__v135.konuBaslat(COG_KONULAR[0]) === 1);
    const oturumlar = window.__v135.hazirlikOkul();
    ok("Coğrafya hazırlığı yarın (22.12) başlıyor",
      oturumlar[0] === "2026-12-22", JSON.stringify(oturumlar));
    ok("son oturum sınavdan 3 gün önce (09.01)",
      oturumlar[oturumlar.length - 1] === "2027-01-09", JSON.stringify(oturumlar));
    ok("geçmiş deneme için hazırlık oturumu üretilmiyor",
      window.__v135.hazirlikDenemeSay() === 0);
    const pin = window.__v135.pin();
    const anahtarlar = Object.keys(pin);
    ok("pin anahtarı /p21 sürümü taşıyor",
      anahtarlar.length > 0 && anahtarlar.every(a => a.indexOf("/p21#") >= 0),
      anahtarlar[0]);
    ok("geri sayım Coğrafya sınavına (12.01.2027)",
      window.__v135.geriSayim() === "2027-01-12", window.__v135.geriSayim());
    ok("deneme serisi var (ivme ölçümü için veri hazır)", window.__v135.seriVar() > 0,
      window.__v135.seriVar());
    ok("İvme Ölçer geçmiş hedefe tempo hesaplamıyor",
      window.__v135.momentum() === null, JSON.stringify(window.__v135.momentum()));
  }

  /* ============ 2) TÜM SINAVLAR GEÇTİ ============ */
  console.log("\n== 2) Hiç gelecek sınav yok: kilit ve rejim yok ==");
  {
    window.__v135.kur("2026-12-20", []);
    const g = window.__v135.gun("2026-12-21");
    ok("kalan gün null (0 değil)", g.dl === null, g.dl);
    ok("sıradaki sınav yok", g.siradaki === null, JSON.stringify(g.siradaki));
    ok("rejim yok", g.rejim === null, g.rejim);
    ok("kilit bandı yok", window.__v135.bant().indexOf("yeni konu başlatma kilitli") < 0);
    ok("konu başlatma serbest", window.__v135.konuBaslat(COG_KONULAR[0]) === 1);
  }

  /* ============ 3) SIRADAKİ SINAV SON HAFTADA ============ */
  console.log("\n== 3) Coğrafya 5 gün ötede: kilit yalnız o hafta ==");
  {
    const yakin = { id: "cog2", lesson: "Coğrafya", date: "2026-12-26", time: "09:10", topics: COG_KONULAR.slice() };
    window.__v135.kur("2026-12-20", [yakin]);
    const g = window.__v135.gun("2026-12-21");
    ok("kalan gün 5", g.dl === 5, g.dl);
    const bant = window.__v135.bant();
    ok("bant ders adını söylüyor", /Coğrafya sınavına 5 gün kaldı/.test(bant), bant);
    ok("yeni konu başlatma o hafta kilitli (adım 0'da kalır)",
      window.__v135.konuBaslat(COG_KONULAR[0]) === 0);
  }

  /* ============ 4) DENEME DAHA YAKINSA DENEME SAYILIR ============ */
  console.log("\n== 4) Deneme yakınsa geri sayım denemeye ==");
  {
    window.__v135.kur("2026-12-25", [JSON.parse(JSON.stringify(cog))]);
    const g = window.__v135.gun("2026-12-21");
    ok("kalan gün 4 (deneme)", g.dl === 4 && g.siradaki.kaynak === "deneme", JSON.stringify(g.siradaki));
    ok("geri sayım deneme tarihine", window.__v135.geriSayim() === "2026-12-25",
      window.__v135.geriSayim());
  }

  /* ============ 5) SINAV GÜNÜ ============ */
  console.log("\n== 5) Sınav günü 0 sayılır, ertesi gün düşer ==");
  {
    window.__v135.kur("2026-12-20", [JSON.parse(JSON.stringify(cog))]);
    ok("12.01'de Coğrafya hâlâ sıradaki (0 gün)",
      window.__v135.gun("2027-01-12").dl === 0);
    ok("13.01'de geçmiş (null)", window.__v135.gun("2027-01-13").dl === null);
  }
} catch (e) {
  kalan++; hatalar.push("koşum hatası: " + (e && (e.stack || e.message)));
  console.log("  ✗ koşum hatası → " + (e && (e.stack || e.message)));
}

window.close();
console.log("\n──────────────────────────────────────────────────────────");
console.log(kalan === 0
  ? "v135 geçen deneme — " + gecen + "/" + gecen + " geçti ✓"
  : "v135 geçen deneme — " + gecen + " geçti, " + kalan + " kaldı ✗\n  - " + hatalar.join("\n  - "));
process.exit(kalan === 0 ? 0 : 1);
