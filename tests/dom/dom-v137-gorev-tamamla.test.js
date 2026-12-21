#!/usr/bin/env node
/* ============================================================
   v137 — HAZIRLIK GÖREVİ TIKLA-TAMAMLA (Google Tasks modeli)
   KULLANICI (21.12): "22'sinde Biyoloji ilk hazırlık vardı, şimdi yok
   oldu. Bugün görev yok diyor. Görevin tamamlanmış sayılması için
   Google Tasks'teki gibi ona tıklanması gerekir; tıklanmazsa sonraki
   güne aktarılsın."

   ÖLÇÜLEN SORUN: hazırlık satırları "bugün herhangi bir çalışma var mı"
   kuralına bağlıydı:
   - Oturum günü başka dersten çalışılınca satır aynı gün düşüyordu.
   - Ertesi gün "o gün çalışılmıştı" diye oturum hiç taşınmıyordu.
   Yani görev, kullanıcı dokunmadan kayboluyordu.

   v137 kuralı: hazırlık oturumu YALNIZ "Bitti" tıklamasıyla tamamlanır.
   Tıklanmazsa sınav gününe kadar (21 gün pencere) her gün taşınır.

   BU TEST gerçek DOM tıklamasını simüle eder (Bitti düğmesi → click
   delegasyonu → kayıt + yeniden çizim).
   ============================================================ */
const fs = require("fs");
const path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");

const ROOT = path.join(__dirname, "../..");
const html = fs.readFileSync(path.join(ROOT, "site/index.html"), "utf8");
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

function freshEnv() {
  const dom = new JSDOM(html, {
    url: "https://x/",
    virtualConsole: new VirtualConsole(),
    runScripts: "outside-only"
  });
  const w = dom.window;
  w.eval(blocks[0]);
  w.eval(blocks[1] + `
    /* Tıklama delegasyonu DOMContentLoaded içinde kayıtlıdır. */
    document.dispatchEvent(new Event("DOMContentLoaded"));
    state.user = { name: "A", grade: "10" };
    state.settings = { okz: {} };
    state.topics = {}; state.questions = []; state.notifications = [];
    state.memory = {}; state.dailyTasks = { study: false, read: false, solve: false, date: null };
    state.exams = []; state.prepTamamlanan = {};
    const konular = [
      "Biyoloji > Hücre", "Biyoloji > Kalıtım", "Biyoloji > Ekosistem",
      "Biyoloji > Sinir Sistemi", "Biyoloji > Sindirim Sistemi", "Biyoloji > Genetik"
    ];
    state.plan = {
      targetDate: "2026-12-20", targetNet: 95,
      schoolExams: [{ id: "bio1", lesson: "Biyoloji", date: "2027-01-04", time: "09:10", topics: konular }],
      examTime: "09:10"
    };
    localStorage.removeItem("am_hazirlik_sabit_v1");
    todayStr = function () { return "2026-12-21"; };
    hazirlikPlani();   // pinler yazılır: ilk oturum 22.12, ikinci 01.01

    var __basliklar = function () { return gunlukGorevler().map(g => g.baslik); };
    var __bittiDugmesi = function (anahtarParca) {
      currentPage = "tasks";
      renderTasks(document.getElementById("main-content"));
      const btns = Array.prototype.slice.call(document.querySelectorAll('[data-act="prepTamamla"]'));
      if (!anahtarParca) return btns[0] || null;
      return btns.filter(b => (b.getAttribute("data-keys") || "").indexOf(anahtarParca) >= 0)[0] || null;
    };
    var __senaryo = function () {
      const out = {};
      /* A) 22.12 oturum günü: Matematik çalışıldı, satır DURUYOR + tıklama */
      todayStr = function () { return "2026-12-22"; };
      state.topics["Matematik > Türev"] = { step: 2, son_adim_tarihi: "2026-12-22" };
      state.dailyTasks = { study: true, read: true, solve: true, date: "2026-12-22" };
      out.a_satir = __basliklar().filter(t => t.indexOf("Biyoloji") >= 0);
      const btnA = __bittiDugmesi("bio1#1@2026-12-22");
      out.a_dugmeVar = !!btnA;
      out.a_dugmeAnahtar = btnA ? btnA.getAttribute("data-keys") : "";
      if (btnA) btnA.click();
      out.a_kayit = state.prepTamamlanan["bio1#1@2026-12-22"] || "";
      out.a_sonraSatirVar = __basliklar().some(t => t.indexOf("Biyoloji") >= 0);

      /* B) Tıklanmadı: 23.12'de taşınmış satır + bildirim + snapshot */
      state.prepTamamlanan = {};
      state.topics = { "Matematik > Türev": { step: 2, son_adim_tarihi: "2026-12-22" },
                       "Matematik > Geometri": { step: 1, son_adim_tarihi: "2026-12-23" } };
      state.dailyTasks = { study: true, read: false, solve: false, date: "2026-12-23" };
      state.notifications = [];
      todayStr = function () { return "2026-12-23"; };
      out.b_satir = __basliklar().filter(t => t.indexOf("aktarıldı") >= 0 && t.indexOf("Biyoloji") >= 0);
      processDueNotifications();
      out.b_bildirim = state.notifications.filter(n => n.topicKey && n.topicKey.indexOf("prepAktarildi@") === 0).length;
      hazirlikPlaniKaydet();
      out.b_snapshot = (state.plan.hazirlikPlani || []).filter(x => x.bildirim && x.bildirim.indexOf("Aktarıldı") === 0).length;
      const btnB = __bittiDugmesi("bio1#1@2026-12-22");
      if (btnB) btnB.click();
      out.b_tikSonraSatirVar = __basliklar().some(t => t.indexOf("aktarıldı") >= 0 && t.indexOf("Biyoloji") >= 0);
      hazirlikPlaniKaydet();
      out.b_snapshotSonra = (state.plan.hazirlikPlani || []).filter(x => x.bildirim && x.bildirim.indexOf("Aktarıldı") === 0).length;
      out.b_snapshot22 = (state.plan.hazirlikPlani || []).filter(x => x.date === "2026-12-22" && x.ders === "Biyoloji").length;
      todayStr = function () { return "2026-12-24"; };
      out.b_ertesiSatirVar = __basliklar().some(t => t.indexOf("Biyoloji") >= 0);

      /* C) Pencere + oturumların bağımsızlığı + sınav sonrası */
      state.prepTamamlanan = {};
      state.topics = {}; state.dailyTasks = { study: false, read: false, solve: false, date: null };
      todayStr = function () { return "2027-01-01"; };   // ikinci oturum günü, ilki 10 gün önce
      out.c_tasinan = kacirilanOturumlar().filter(x => x.ders === "Biyoloji").map(x => x.date);
      /* Not: sınav 3 gün içindeyse jenerik "sınavına hazırlık" satırı da
         çıkar; oturum satırı "sınavdan 3 gün" ekiyle ayırt edilir. */
      out.c_bugunSatirVar = __basliklar().some(t => t.indexOf("Biyoloji sınavına hazırlık · sınavdan") >= 0);
      const btnC = __bittiDugmesi("@2027-01-01");
      out.c_bugunDugmeVar = !!btnC;
      if (btnC) btnC.click();
      out.c_bugunTikSonraVar = __basliklar().some(t => t.indexOf("Biyoloji sınavına hazırlık · sınavdan") >= 0);
      out.c_tasinanHalaVar = kacirilanOturumlar().some(x => x.ders === "Biyoloji" && x.date === "2026-12-22");
      todayStr = function () { return "2027-01-05"; };   // sınav (04.01) geçti
      out.c_sinavSonrasi = kacirilanOturumlar().filter(x => x.ders === "Biyoloji").length;
      return out;
    };
  `);
  return { dom, w };
}

let failures = 0;
function check(name, ok, detail) {
  console.log((ok ? "✓ " : "✗ FAIL ") + name + (detail ? " — " + detail : ""));
  if (!ok) failures++;
}

{
  const { dom, w } = freshEnv();
  const r = w.eval(`__senaryo()`);

  check("22.12: Matematik çalışılsa da Biyoloji satırı duruyor",
    r.a_satir.length >= 1, JSON.stringify(r.a_satir));
  check("'Bitti' düğmesi var ve doğru oturum anahtarını taşıyor",
    r.a_dugmeVar && r.a_dugmeAnahtar.indexOf("bio1#1@2026-12-22") === 0, r.a_dugmeAnahtar);
  check("tıklama kaydı oluşturuyor (prepTamamlanan)",
    r.a_kayit === "2026-12-22", r.a_kayit);
  check("tıklanan satır listeden düşüyor",
    r.a_sonraSatirVar === false);
  check("23.12: tıklanmamış oturum 'aktarıldı' satırıyla geliyor",
    r.b_satir.length >= 1, JSON.stringify(r.b_satir));
  check("23.12: başka çalışma bildirim üretimini engellemiyor",
    r.b_bildirim === 1, "bildirim=" + r.b_bildirim);
  check("23.12: snapshot'a taşıma satırı yazılıyor",
    r.b_snapshot >= 1, "satir=" + r.b_snapshot);
  check("taşınan satır tıklanınca düşüyor",
    r.b_tikSonraSatirVar === false);
  check("tıklama sonrası snapshot temiz (taşıma yok, 22.12 satırı yok)",
    r.b_snapshotSonra === 0 && r.b_snapshot22 === 0,
    "tasima=" + r.b_snapshotSonra + " 22.12=" + r.b_snapshot22);
  check("24.12: bitirilen oturum geri gelmiyor",
    r.b_ertesiSatirVar === false);
  check("01.01: 10 gün önceki tıklanmamış oturum hâlâ taşınıyor (pencere 21)",
    r.c_tasinan.includes("2026-12-22"), JSON.stringify(r.c_tasinan));
  check("01.01: bugünkü oturumun kendi satırı da var",
    r.c_bugunSatirVar === true && r.c_bugunDugmeVar === true);
  check("01.01: bugünkü oturum tıklanınca yalnız o düşüyor, taşınan kalıyor",
    r.c_bugunTikSonraVar === false && r.c_tasinanHalaVar === true);
  check("05.01: sınav geçince Biyoloji kaçırılanı duruyor",
    r.c_sinavSonrasi === 0, "sayi=" + r.c_sinavSonrasi);
  dom.window.close();
}

console.log(failures === 0 ? "\nALL PASS" : "\n" + failures + " FAILURE(S)");
process.exit(failures === 0 ? 0 : 1);
