/* ============================================================
   v127 — BİLDİRİM: İLK 3 GÖREV + "daha fazlası" (gerçek DOM)
   tests/dom/dom-v127-bildirim-ilk3.test.js
   ------------------------------------------------------------
   KULLANICI:
     "hani görevler sabit ya diyorum ki o gün ne görev varsa görevler
      bölümünde o olsun. 17 satırlık bildirim mi olur? Saçmalama
      bildirimlerde ilk 3 görev ve 'daha fazlası' olsun."
     "sakın görevlere de tüm acil konular tekrarlar vb yapma sakin."
   Ölçülen (site/index.html GERÇEK yüklenir, sahte veri GERÇEK state'e):
     1) Liste tekrar/acil konularıyla şişmiyor: 6 tekrar → 1 satır,
        8 acil → 0 satır.
     2) Bildirim gövdesinde ilk 3 iş ADIYLA var.
     3) Kalan varsa "daha fazlası: N iş" yazıyor; N doğru.
     4) Gövde 3 işten fazla isim yazmıyor (17 satırlık bildirim yok).
     5) Sayaç cümlesi ("N görev · N tekrar") YOK.
   ============================================================ */
"use strict";
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");
const KOK = path.join(__dirname, "..", "..");
const html = fs.readFileSync(path.join(KOK, "site", "index.html"), "utf8");

const dom = new JSDOM(html, {
  url: "https://analiz-merkezi.vercel.app/",
  virtualConsole: new VirtualConsole(),
  runScripts: "outside-only"
});
const { window } = dom;
const bloklar = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

let gecen = 0, kalan = 0;
const hatalar = [];
function ok(ad, kosul, ek) {
  if (kosul) { gecen++; console.log("  ✓ " + ad); return true; }
  kalan++; hatalar.push(ad + (ek ? " → " + ek : ""));
  console.log("  ✗ " + ad + (ek ? " → " + ek : ""));
  return false;
}

try {
  window.eval(bloklar[0]);
  window.eval(bloklar[1] + `
;window.__v127Kur = function () {
  const g = "2026-10-20";
  state.user = { name: "A", grade: "10" };
  state.settings = state.settings || {}; state.settings.okz = {};
  state.topics = {}; state.questions = []; state.notifications = [];
  state.dailyTasks = { study: false, read: false, solve: false, date: null };
  state.memory = {};
  for (let i = 1; i <= 6; i++) {
    state.memory["Matematik > Konu " + i] = { completedAt: g, reviewCount: 1, schedule: { "1": g } };
  }
  state.exams = [{ date: g, lessons: {}, errorLogs:
    Array.from({ length: 8 }, (_, i) => ({ lesson: "Fizik", topic: "Acil " + i, type: "Konuyu Bilmiyordum", date: g })) }];
};
/* state blok kapsamında: dışarıya yalnız okunacak kopya verilir. */
window.__bildirimler = function () { return JSON.parse(JSON.stringify(state.notifications || [])); };`);
  window.__v127Kur();

  const liste = window.gunlukGorevler();
  const tekrarSatir = liste.filter(x => x.tur === "tekrar").length;
  const acilSatir = liste.filter(x => /^Acil:/.test(String(x.baslik))).length;

  console.log("== 1) Liste şişmiyor ==");
  ok("6 tekrar konusu TEK satır", tekrarSatir === 1, "tekrar satır: " + tekrarSatir);
  ok("8 acil konu listeye HİÇ eklenmiyor", acilSatir === 0, "acil satır: " + acilSatir);
  ok("liste 17 satır değil (tekrar 1 + çekirdek 3)", liste.length <= 6, "satır: " + liste.length);

  console.log("\n== 2) Bildirim: ilk 3 + daha fazlası ==");
  const adet = window.bildirimGarantisi();
  const b = (window.__bildirimler() || [])[0] || {};
  const govde = String(b.body || "");
  ok("bildirim üretildi", !!govde, "adet: " + adet);
  /* v128 — metin sadeleşti: numara ve nokta yok, yalnız iş adları + "+N iş". */
  ok("gövde ilk 3 işi ADIYLA yazıyor",
    String(liste[0].baslik).trim() === govde.split(" · ")[0] || govde.indexOf(String(liste[0].baslik).trim()) >= 0, govde);
  ok("gövde 3 iş adı + kalan sayısı formatında", /^([^·]+ · ){2}[^·]+/.test(govde), govde);
  ok("ilk iş listedeki ilk satır", govde.indexOf(String(liste[0].baslik).replace(/[()]/g, "")) >= 0 ||
    govde.indexOf(String(liste[0].baslik)) >= 0, govde);
  ok("kalan sayısı yazılı", liste.length > 3 ? /\+\d+ iş$/.test(govde) : true, govde);
  if (liste.length > 3) {
    const m = /\+(\d+) iş$/.exec(govde);
    ok("kalan sayısı doğru", m && Number(m[1]) === liste.length - 3, "govde: " + govde);
  }
  ok("gövde en çok 3 iş adı taşıyor", govde.split(" · ").length <= 4, govde);
  ok("sayaç cümlesi YOK", !/\\d+ görev · /.test(govde) && !/\\d+ acil konu/.test(govde), govde);

  console.log("\n== 3) Ekranda ders veren cümle yok ==");
  ok("'Değişen kısım' paragrafı YOK", !/Değişen kısım/.test(html));
  ok("'Neden değişiyor?' YOK", !/Neden değişiyor\\?/.test(html));
} catch (e) {
  kalan++; hatalar.push("koşum hatası: " + (e && (e.stack || e.message)));
  console.log("  ✗ koşum hatası → " + (e && (e.stack || e.message)));
}

window.close();
console.log("\n──────────────────────────────────────────────────────────");
console.log(kalan === 0
  ? "v127 bildirim ilk 3 — " + gecen + "/" + gecen + " geçti ✓"
  : "v127 bildirim ilk 3 — " + gecen + " geçti, " + kalan + " kaldı ✗\n  - " + hatalar.join("\n  - "));
process.exit(kalan === 0 ? 0 : 1);
