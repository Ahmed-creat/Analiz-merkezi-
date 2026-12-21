/* ============================================================
   v134 — PLAN PİNİ BAYATLAMAZ (deneme tarihi / oturum sayısı değişince)
   tests/dom/dom-v134-plan-pin-tazelik.test.js
   ------------------------------------------------------------
   KULLANICI (11 Aralık 2026):
     "Planlamada hata var. Baksana.
      Deneme öncesi son tekrar (6/6) (denemeye 15 gün)
      ... 15 gun kalmis yeni konu acma diyor."
   ÖLÇÜLEN GERÇEK (canlı app_states, kullanıcı 7490b2fb):
     • deneme: 2026-12-20
     • üretilen oturumlar: 30 Kasım – 5 Aralık (hepsi GEÇMİŞ)
     • son oturum "SON TEKRAR" denemeden 15 gün önceye çakılı
   KÖK NEDEN (v128'de eklenen sabitleme):
     Pin anahtarı yalnız "examId#sıra" idi; sınav TARİHİ anahtarda yoktu.
     Kullanıcı hedefi 8 → 20 Aralık yapınca eski günler AYNEN geri yazıldı.
     Oturum sayısı değişince de sıra numaraları başka oturumlara kaydı.
   ÇÖZÜM (v134):
     Pin anahtarı = "examId@sınavTarihi/oturumSayısı#sıra".
     Pin yalnız şu üçü birlikte doğruysa geçerli:
       1) aynı sınav tarihi, 2) aynı oturum sayısı,
       3) oturumlardan en az biri bugün/gelecekte.
     Aksi hâlde plan bugünden yeniden kurulur.
   ÖLÇÜLEN: plan artık geçmişte donmaz, "son tekrar" denemeden 3 gün öncedir;
            ama tarih/sayı değişmediği sürece günler KAYMAZ (v128 korunur).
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
;window.__v134 = {
  kur: function (hedef, konuSayisi) {
    state.user = { name: "A", grade: "10" };
    state.settings = { okz: {} };
    state.topics = {}; state.questions = []; state.notifications = [];
    state.memory = {}; state.dailyTasks = { study: false, read: false, solve: false, date: null };
    const loglar = [];
    for (let i = 1; i <= konuSayisi; i++) {
      loglar.push({ lesson: "Matematik", topic: "Konu " + i, type: "Konuyu Bilmiyordum", date: "2026-10-27" });
    }
    state.exams = [{ date: "2026-10-27", lessons: {}, errorLogs: loglar }];
    state.plan = { targetDate: hedef, targetNet: 95, schoolExams: [], examTime: "09:10" };
  },
  pinle: function (obj) { localStorage.setItem("am_hazirlik_sabit_v1", JSON.stringify(obj)); },
  pin: function () { try { return JSON.parse(localStorage.getItem("am_hazirlik_sabit_v1") || "{}"); } catch (e) { return {}; } },
  temizle: function () { localStorage.removeItem("am_hazirlik_sabit_v1"); },
  plan: function (bugun) {
    todayStr = function () { return bugun; };
    return hazirlikPlani().filter(x => x.kaynak === "deneme").map(x => ({
      date: x.date, gunOnce: x.gunOnce, son: !!x.son, tekrar: !!x.tekrar,
      sira: x.oturumSira, toplam: x.oturumToplam, konular: (x.konular || []).length
    })).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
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
const gunFarki = (a, b) => Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 86400000);

try {
  /* ============ 1) KULLANICININ GERÇEK HATASI ============ */
  console.log("== 1) Deneme tarihi değişince bayat pin YAPIŞMAZ ==");
  {
    window.__v134.temizle();
    window.__v134.kur("2026-12-08", 4);
    const eski = window.__v134.plan("2026-11-29");
    ok("eski hedefle plan üretildi", eski.length > 0, "satır: " + eski.length);
    const eskiPin = window.__v134.pin();
    ok("eski plan günleri pine yazıldı", Object.keys(eskiPin).length > 0,
      Object.keys(eskiPin).length + " anahtar");

    /* Kullanıcı hedefi 20 Aralık'a çekti — pin ESKİ tarihten kalma. */
    window.__v134.kur("2026-12-20", 4);
    const yeni = window.__v134.plan("2026-12-11");
    ok("yeni planda geçmiş gün YOK", yeni.every(x => x.date >= "2026-12-11"),
      JSON.stringify(yeni.map(x => x.date)));

    const son = yeni[yeni.length - 1];
    ok("son oturum denemeden 3 gün önce (17 Aralık)",
      son && son.date === "2026-12-17", son && son.date);
    ok("son oturum 'son tekrar' işaretli", !!(son && son.son));

    /* KULLANICININ ŞİKAYETİ: son tekrar 15 gün önceye çakılıydı. */
    ok("son tekrar denemeden 15 gün öncesine ÇAKILI DEĞİL",
      son && son.gunOnce === 3, son && ("denemeye " + son.gunOnce + " gün"));
    ok("hiçbir oturum denemeden 3 günden erken bitmiyor",
      son && son.gunOnce >= 3, son && son.gunOnce);
  }

  /* ============ 2) OTURUM SAYISI DEĞİŞİNCE ============ */
  console.log("\n== 2) Oturum sayısı değişince sıralar başka oturuma kaymaz ==");
  {
    window.__v134.temizle();
    window.__v134.kur("2026-12-20", 12);
    const cok = window.__v134.plan("2026-12-11");
    ok("çok konulu plan üretildi", cok.length > 0, "satır: " + cok.length);

    /* Konu sayısı düştü → oturum sayısı da düşer. */
    window.__v134.kur("2026-12-20", 2);
    const az = window.__v134.plan("2026-12-11");
    ok("az konulu planda geçmiş gün YOK", az.every(x => x.date >= "2026-12-11"),
      JSON.stringify(az.map(x => x.date)));
    const son = az[az.length - 1];
    ok("son oturum yine denemeden 3 gün önce", son && son.date === "2026-12-17", son && son.date);
    /* Eski pinlerden gelen gün varsa 11 Aralık'tan küçük olurdu. */
    ok("bayat gün sızmıyor (hepsi bugünden sonra)", az.every(x => x.date > "2026-12-11"),
      JSON.stringify(az.map(x => x.date)));
  }

  /* ============ 3) v128 KORUNUYOR: aynı koşulda plan KAYMAZ ============ */
  console.log("\n== 3) Tarih/sayı değişmezse plan KAYMAZ (v128) ==");
  {
    window.__v134.temizle();
    /* Konu sayısı düşük: oturum sayısı gün geçtikçe DEĞİŞMEZ → pinler geçerli
       kalır ve günler kaymaz. (Konu çoksa oturum sayısı sınava yaklaştıkça
       düşer; o durum 3b'de ayrı ölçülür — plan küçülmesi tasarım gereğidir.) */
    window.__v134.kur("2026-12-20", 4);
    const gunler = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-05", "2026-12-08"];
    const ilk = window.__v134.plan(gunler[0]).map(x => x.date);
    ok("ilk açılışta plan üretildi", ilk.length > 0, "satır: " + ilk.length);

    let kayma = 0, silinen = 0;
    let onceki = ilk.slice();
    gunler.slice(1).forEach(g => {
      const simdi = window.__v134.plan(g).map(x => x.date);
      const yeni = simdi.filter(d => onceki.indexOf(d) < 0);
      const gitti = onceki.filter(d => simdi.indexOf(d) < 0);
      if (yeni.length) { kayma += yeni.length; console.log("   " + g + " KAYAN: " + JSON.stringify(yeni)); }
      if (gitti.length) { silinen += gitti.length; console.log("   " + g + " SİLİNEN: " + JSON.stringify(gitti)); }
      onceki = simdi;
    });
    ok("hiçbir oturum günü KAYMADI", kayma === 0, "kayan: " + kayma);
    ok("hiçbir oturum SİLİNMEDİ", silinen === 0, "silinen: " + silinen);
  }

  /* ============ 3b) OTURUM SAYISI DÜŞERSE PLAN KÜÇÜLÜR (tasarım) ============ */
  console.log("\n== 3b) Sınava yaklaşınca oturum sayısı düşer, geçmiş gün sızmaz ==");
  {
    window.__v134.temizle();
    window.__v134.kur("2026-12-20", 12);
    const ilk = window.__v134.plan("2026-11-30");
    const sonra = window.__v134.plan("2026-12-08");
    console.log("   30 Kasım: " + ilk.length + " oturum → 8 Aralık: " + sonra.length + " oturum");
    ok("plan hâlâ bugünde/gelecekte", sonra.every(x => x.date >= "2026-12-08"),
      JSON.stringify(sonra.map(x => x.date)));
    ok("son oturum yine denemeden 3 gün önce",
      sonra[sonra.length - 1].date === "2026-12-17", sonra[sonra.length - 1].date);
    /* Küçülme olsa bile hiçbir oturum GEÇMİŞE düşmez. */
    ok("geçmişe düşen oturum yok", sonra.every(x => x.date >= "2026-12-08"),
      JSON.stringify(sonra.map(x => x.date)));
  }

  /* ============ 4) PIN ANAHTARI ============ */
  console.log("\n== 4) Pin anahtarı tarih + oturum sayısı taşır ==");
  {
    window.__v134.temizle();
    window.__v134.kur("2026-12-20", 6);
    window.__v134.plan("2026-11-30");
    const pin = window.__v134.pin();
    const anahtarlar = Object.keys(pin);
    ok("pin anahtarı var", anahtarlar.length > 0);
    ok("anahtar sınav tarihini taşıyor", /@2026-12-20/.test(anahtarlar[0]), anahtarlar[0]);
    ok("anahtar oturum sayısını taşıyor", /\/\d+\/p21#/.test(anahtarlar[0]), anahtarlar[0]);
    ok("bayat anahtar diske yazılmıyor (yalnız geçerli günler)",
      anahtarlar.every(a => pin[a] >= "2026-11-30"),
      JSON.stringify(pin));
  }

  /* ============ 5) HEDEF GEÇMİŞTE ============ */
  console.log("\n== 5) Deneme geçmişteyse plan üretilmez ==");
  {
    window.__v134.temizle();
    window.__v134.kur("2026-12-05", 6);
    const p = window.__v134.plan("2026-12-11");
    ok("geçmiş deneme için oturum yok", p.length === 0, "satır: " + p.length);
  }

  /* ============ 6) GECE YARISI / AYNI GÜN ============ */
  console.log("\n== 6) Son oturum her zaman deneme − 3 gün ==");
  {
    const senaryolar = [
      { hedef: "2026-12-20", bugun: "2026-12-01", beklenen: "2026-12-17" },
      { hedef: "2026-12-20", bugun: "2026-12-11", beklenen: "2026-12-17" },
      { hedef: "2026-12-20", bugun: "2026-12-15", beklenen: "2026-12-17" },
      { hedef: "2027-01-10", bugun: "2026-12-11", beklenen: "2027-01-07" }
    ];
    senaryolar.forEach(s => {
      window.__v134.temizle();
      window.__v134.kur(s.hedef, 8);
      const p = window.__v134.plan(s.bugun);
      const son = p[p.length - 1];
      ok("bugün " + s.bugun + " → son oturum " + s.beklenen,
        !!son && son.date === s.beklenen, son && son.date);
      if (son) {
        ok("  · deneme − 3 = " + gunFarki(son.date, s.hedef) + " gün",
          gunFarki(son.date, s.hedef) === 3, gunFarki(son.date, s.hedef));
      }
    });
  }

  /* ============ 7) METİN ÇELİŞMİYOR ============ */
  console.log("\n== 7) '15 gün kala yeni konu açma' metni tekrar etmiyor ==");
  {
    /* Kullanıcının gördüğü cümle deneme − 3'e bağlı; 15 gün kala
       "son tekrar" bloğu çizilmediği için o cümle de çıkmaz. */
    window.__v134.temizle();
    window.__v134.kur("2026-12-20", 6);
    const onbes = window.__v134.plan("2026-12-05");
    ok("denemeye 15 gün kala 'son tekrar' oturumu YOK",
      !onbes.some(x => x.son && x.gunOnce === 15),
      JSON.stringify(onbes.map(x => x.gunOnce)));
    ok("denemeye 15 gün kala plan bugünde/gelecekte",
      onbes.every(x => x.date >= "2026-12-05"),
      JSON.stringify(onbes.map(x => x.date)));
  }
} catch (e) {
  kalan++; hatalar.push("koşum hatası: " + (e && (e.stack || e.message)));
  console.log("  ✗ koşum hatası → " + (e && (e.stack || e.message)));
}

window.close();
console.log("\n──────────────────────────────────────────────────────────");
console.log(kalan === 0
  ? "v134 plan pini — " + gecen + "/" + gecen + " geçti ✓"
  : "v134 plan pini — " + gecen + " geçti, " + kalan + " kaldı ✗\n  - " + hatalar.join("\n  - "));
process.exit(kalan === 0 ? 0 : 1);
