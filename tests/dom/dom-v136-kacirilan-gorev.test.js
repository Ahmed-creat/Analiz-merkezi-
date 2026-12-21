#!/usr/bin/env node
/* ============================================================
   v136 — KAÇIRILAN HAZIRLIK OTURUMU GÖREV/BİLDİRİM REGRESYONU
   KULLANICI (21 Aralık): "Bugün biyoloji sınavına hazırlık var, güne
   geçtiği anda o görev yok oluyor."

   ÖLÇÜLEN SORUN: kacirilanOturumlar() geçmiş günü "bugün" yapıp
   hazirlikPlani()'ı yeniden kurarken pin bloğu tamamen atlanıyordu;
   oturum günleri geçmiş güne göre KAYIYORDU (23'üne pinli oturum,
   24'ü hesabında 24'üne çıkıyordu) → kac.date === ds hiç tutmuyor →
   kaçırılan oturum bulunamıyor → görev ertesi gün yok oluyordu.

   v136 düzeltmesi: pinler geçmiş hesapta da UYGULANIR, yalnız diske
   yazma gerçek günde olur; kaçırılan oturuma uygulama içi bildirim +
   sunucu push'u için bugüne taşınmış snapshot satırı eklenir.

   BU TEST: senaryoyu uçtan uca kurar (Biyoloji 05.01.2027, 6 konu).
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
  // NOT: let/const global'leri window.eval script-aralıklarında paylaşılmaz;
  // bu yüzden uzman yardımcısı (senaryo fonksiyonları) gömülü script'in
  // SONUNA eklenir ve tüm kontroller tek büyük eval içinde yapılır.
  const w = dom.window;
  w.eval(blocks[0]);
  w.eval(blocks[1] + `
    state.user = { name: "A", grade: "10" };
    state.settings = { okz: {} };
    state.topics = {}; state.questions = []; state.notifications = [];
    state.memory = {}; state.dailyTasks = { study: false, read: false, solve: false, date: null };
    state.exams = [];
    const konular = [
      "Biyoloji > Hücre", "Biyoloji > Kalıtım", "Biyoloji > Ekosistem",
      "Biyoloji > Sinir Sistemi", "Biyoloji > Sindirim Sistemi", "Biyoloji > Genetik"
    ];
    state.plan = {
      targetDate: "2026-12-20", targetNet: 95,
      schoolExams: [{ id: "bio1", lesson: "Biyoloji", date: "2027-01-05", time: "09:10", topics: konular }],
      examTime: "09:10"
    };
    localStorage.removeItem("am_hazirlik_sabit_v1");
    var __gun = function (ds) {
      todayStr = function () { return ds; };
      const plan = hazirlikPlani().filter(x => x.kaynak === "okul");
      const kac = kacirilanOturumlar();
      const gorevler = (typeof gunlukGorevler === "function" ? gunlukGorevler() : [])
        .map(x => x.baslik || "").filter(t => t.indexOf("Biyoloji") >= 0 || t.indexOf("oturum") >= 0);
      return {
        planTarihleri: plan.map(x => x.date),
        kacTarihleri: kac.map(x => x.date),
        kacGunGecti: kac.map(x => x.gunGecti),
        gorevBasliklari: gorevler,
        pinSayisi: Object.keys(JSON.parse(localStorage.getItem("am_hazirlik_sabit_v1") || "{}")).length
      };
    };
    /* Senaryo 2 — bildirim + snapshot. v137 notu: "çalışma varsa baskılama"
       kuralı KALDIRILDI; tamamlama yalnız tıklamayla olur (aşağıda ölçülür). */
    var __senaryo2 = function () {
      todayStr = function () { return "2026-12-22"; };
      hazirlikPlani();
      todayStr = function () { return "2026-12-24"; };
      processDueNotifications();
      const aktarim = state.notifications.filter(n => n.topicKey && n.topicKey.indexOf("prepAktarildi@") === 0);
      const ilkBaslik = aktarim.length ? aktarim[0].title : "";
      hazirlikPlaniKaydet();
      const snap = (state.plan.hazirlikPlani || [])
        .filter(x => x.date === "2026-12-24" && x.ders === "Biyoloji")
        .map(x => x.bildirim);
      /* Bugün BAŞKA ders çalışılmış: bildirim ve taşıma yine VAR (v137). */
      state.notifications = [];
      state.dailyTasks = { study: true, read: false, solve: false, date: "2026-12-24" };
      processDueNotifications();
      hazirlikPlaniKaydet();
      const calismaVarkenBildirim = state.notifications.filter(n => n.topicKey && n.topicKey.indexOf("prepAktarildi@") === 0).length;
      const calismaVarkenTasima = (state.plan.hazirlikPlani || []).filter(x => x.bildirim && x.bildirim.indexOf("Aktarıldı") === 0).length;
      /* Görev tıklanarak bitirilince ikisi de yok. */
      prepGorevTamamla(kacirilanOturumlar()[0].anahtar);
      state.notifications = [];
      processDueNotifications();
      hazirlikPlaniKaydet();
      return {
        aktarimSayisi: aktarim.length,
        aktarimBasligi: ilkBaslik,
        snap: snap,
        calismaVarkenBildirim: calismaVarkenBildirim,
        calismaVarkenTasima: calismaVarkenTasima,
        tikSonrasiBildirim: state.notifications.filter(n => n.topicKey && n.topicKey.indexOf("prepAktarildi@") === 0).length,
        tikSonrasiTasima: (state.plan.hazirlikPlani || []).filter(x => x.bildirim && x.bildirim.indexOf("Aktarıldı") === 0).length
      };
    };
  `);
  return { dom, w };
}

let failures = 0;
function check(name, ok, detail) {
  console.log((ok ? "✓ " : "✗ FAIL ") + name + (detail ? " — " + detail : ""));
  if (!ok) failures++;
}

/* --- Senaryo 1: zaman akar 22 → 23 → 24 → 26 Aralık --- */
{
  const { dom, w } = freshEnv();
  const r22 = w.eval(`__gun("2026-12-22")`);
  const r23 = w.eval(`__gun("2026-12-23")`);
  const r24 = w.eval(`__gun("2026-12-24")`);
  const r26 = w.eval(`__gun("2026-12-26")`);

  check("22.12: plan 23.12'ye oturum kuruyor",
    r22.planTarihleri.includes("2026-12-23"), JSON.stringify(r22.planTarihleri));
  check("23.12: hazırlık görev satırı var (normal gün)",
    r23.gorevBasliklari.length >= 1, JSON.stringify(r23.gorevBasliklari));
  check("24.12: kaçırılan bulunan 23.12 oturumu",
    r24.kacTarihleri.includes("2026-12-23") && r24.kacGunGecti.includes(1),
    JSON.stringify(r24.kacTarihleri));
  check("24.12: görev satırı 'aktarıldı' diyor (kaybolmadı)",
    /aktarıldı/i.test(r24.gorevBasliklari.join(" ")), JSON.stringify(r24.gorevBasliklari));
  check("26.12: kaçırılan hâlâ görünüyor (3 gün geçmiş)",
    r26.kacTarihleri.includes("2026-12-23") && r26.kacGunGecti.includes(3),
    JSON.stringify(r26.kacTarihleri));
  check("26.12: görev satırı hâlâ var",
    /aktarıldı/i.test(r26.gorevBasliklari.join(" ")), JSON.stringify(r26.gorevBasliklari));
  check("her gün pin sayısı sabit (2)",
    r22.pinSayisi === 2 && r24.pinSayisi === 2 && r26.pinSayisi === 2,
    [r22.pinSayisi, r24.pinSayisi, r26.pinSayisi].join(","));
  check("plan günleri kaymıyor (23.12 sabit)",
    r24.planTarihleri.includes("2026-12-23") && r26.planTarihleri.includes("2026-12-23"),
    JSON.stringify(r26.planTarihleri));
  dom.window.close();
}

/* --- Senaryo 2: bildirim + snapshot + v137 tıklama kuralı --- */
{
  const { dom, w } = freshEnv();
  const r = w.eval(`__senaryo2()`);
  check("kaçırılan için uygulama içi bildirim üretiliyor (tekil)",
    r.aktarimSayisi === 1, "sayi=" + r.aktarimSayisi);
  check("bildirim başlığı kaçırıldığını söylüyor",
    /Kaçırılan/i.test(r.aktarimBasligi), r.aktarimBasligi);
  check("snapshot'ta bugüne taşınmış Aktarıldı satırı var (sunucu push görebilir)",
    r.snap.length >= 1 && /Aktarıldı/.test(r.snap[0]), JSON.stringify(r.snap));
  check("bugün başka ders çalışılsa bile kaçırılan bildirimi gider (v137)",
    r.calismaVarkenBildirim === 1, "aktarim=" + r.calismaVarkenBildirim);
  check("bugün başka ders çalışılsa bile snapshot taşıması yapılır (v137)",
    r.calismaVarkenTasima >= 1, "tasima=" + r.calismaVarkenTasima);
  check("tıklanarak bitirilince bildirim üretilmez",
    r.tikSonrasiBildirim === 0, "aktarim=" + r.tikSonrasiBildirim);
  check("tıklanarak bitirilince snapshot taşıması yapılmaz",
    r.tikSonrasiTasima === 0, "tasima=" + r.tikSonrasiTasima);
  dom.window.close();
}

console.log(failures === 0 ? "\nALL PASS" : "\n" + failures + " FAILURE(S)");
process.exit(failures === 0 ? 0 : 1);
