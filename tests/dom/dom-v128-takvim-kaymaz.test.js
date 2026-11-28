/* ============================================================
   v128 — ÇALIŞMA TAKVİMİ KAYMAZ / GÜN GELİNCE SİLİNMEZ
   tests/dom/dom-v128-takvim-kaymaz.test.js
   ------------------------------------------------------------
   KULLANICI: "Çalışma takviminin sorunu var. O güne geldiği an takvimden
   siliniyor sanki."
   KÖK NEDEN: hazirlikPlani() her açılışta BUGÜNE göre yeniden hesaplanıyor,
   oturum günleri sınava kalan güne göre kaydırılıyordu. Bir gün önce
   "3 Kasım" yazan blok ertesi gün kayboluyordu.
   ÇÖZÜM: oturum günü BİR KEZ atanır (localStorage am_hazirlik_sabit_v1) ve
   sonraki açılışlarda AYNEN korunur.
   Ölçülen: gün ilerledikçe oturum tarihleri DEĞİŞMİYOR.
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
;window.__takvimKur = function () {
  state.user = { name: "A", grade: "10" };
  state.settings = { okz: {} };
  state.topics = {}; state.questions = []; state.notifications = []; state.memory = {};
  state.dailyTasks = { study: false, read: false, solve: false, date: null };
  state.plan = { targetDate: "2026-11-20", targetNet: 90, schoolExams: [] };
  state.exams = [{ date: "2026-10-01", lessons: {}, errorLogs: [
    { lesson: "Matematik", topic: "Türev", type: "Konuyu Bilmiyordum", date: "2026-10-01" },
    { lesson: "Fizik", topic: "Vektörler", type: "Konuyu Bilmiyordum", date: "2026-10-01" },
    { lesson: "Kimya", topic: "Bağlar", type: "ANLAMADIM", date: "2026-10-01" },
    { lesson: "Biyoloji", topic: "Kalıtım", type: "Konuyu Bilmiyordum", date: "2026-10-01" }
  ]}];
};
window.__gun = function (g) {
  todayStr = function () { return g; };
  return JSON.parse(JSON.stringify(hazirlikPlani().map(x => x.date))).sort();
};`);

let gecen = 0, kalan = 0; const hatalar = [];
const ok = (ad, kosul, ek) => {
  if (kosul) { gecen++; console.log("  ✓ " + ad); return true; }
  kalan++; hatalar.push(ad + (ek ? " → " + ek : ""));
  console.log("  ✗ " + ad + (ek ? " → " + ek : ""));
};

try {
  window.__takvimKur();
  console.log("== 1) Gün ilerledikçe oturum günleri SABİT ==");
  const gunler = ["2026-10-27", "2026-10-28", "2026-10-29", "2026-11-02", "2026-11-10"];
  const ilk = window.__gun(gunler[0]);
  ok("ilk açılışta oturumlar üretildi", ilk.length > 0, "adet: " + ilk.length);
  ok("ilk oturum yarına atandı (27 Ekim → 28 Ekim)", ilk.indexOf("2026-10-28") >= 0, JSON.stringify(ilk));

  let kayma = 0, silinen = 0;
  let onceki = ilk.slice();
  gunler.slice(1).forEach(g => {
    const simdi = window.__gun(g);
    const yeni = simdi.filter(d => onceki.indexOf(d) < 0);
    const gitti = onceki.filter(d => simdi.indexOf(d) < 0);
    if (yeni.length) { kayma += yeni.length; console.log("   " + g + " KAYAN: " + JSON.stringify(yeni)); }
    if (gitti.length) { silinen += gitti.length; console.log("   " + g + " SİLİNEN: " + JSON.stringify(gitti)); }
    onceki = simdi;
  });
  ok("hiçbir oturum günü KAYMADI", kayma === 0, "kayan: " + kayma);
  ok("hiçbir oturum SİLİNMEDİ", silinen === 0, "silinen: " + silinen);
  ok("oturum sayısı korunuyor", onceki.length === ilk.length, ilk.length + " → " + onceki.length);

  console.log("\n== 2) Sabitleme cihazda saklanıyor ==");
  const sabit = window.localStorage.getItem("am_hazirlik_sabit_v1");
  ok("sabitleme kaydı var", !!sabit, String(sabit).slice(0, 60));
  ok("sabitleme geçerli JSON", (() => { try { JSON.parse(sabit); return true; } catch (e) { return false; } })());

  console.log("\n== 3) Çıkışta sabitleme de siliniyor ==");
  ok("çıkış temizliği sabitlemeyi kapsıyor", /am_hazirlik_sabit_v1/.test(html) &&
    /am_kasa_yon_v1",[\s\S]{0,120}am_hazirlik_sabit_v1/.test(html));
} catch (e) {
  kalan++; hatalar.push("koşum hatası: " + (e && (e.stack || e.message)));
  console.log("  ✗ koşum hatası → " + (e && (e.stack || e.message)));
}

window.close();
console.log("\n──────────────────────────────────────────────────────────");
console.log(kalan === 0
  ? "v128 takvim — " + gecen + "/" + gecen + " geçti ✓"
  : "v128 takvim — " + gecen + " geçti, " + kalan + " kaldı ✗\n  - " + hatalar.join("\n  - "));
process.exit(kalan === 0 ? 0 : 1);
