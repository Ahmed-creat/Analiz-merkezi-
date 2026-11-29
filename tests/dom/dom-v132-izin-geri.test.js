/* ============================================================
   v132 — İZİN GERİ VERİLDİĞİNDE UYGULAMA ANINDA GÖRÜYOR (gerçek DOM)
   tests/dom/dom-v132-izin-geri.test.js
   ------------------------------------------------------------
   KULLANICI: "Ama kullanıcı tüm site ayarlarını açtığını söylüyor.
   Ayarlar açılmış ama hâlâ bildirim izni verilmedi diyormuş uygulama.
   Hiç bir yolu yokmu o bildirim iznini geri getirmenin?"

   ÖLÇÜLEN KÖK NEDEN:
     İzin değişimi HİÇ DİNLENMİYORDU (permissions.query sayısı = 0).
     Kullanıcı Ayarlar'dan izni açıyor, uygulamaya dönüyor, uygulama izni
     yalnız SAYFA YENİLENİNCE okuyor → ekranda hâlâ "izin verilmedi".

   BEKLENEN DAVRANIŞ:
     İzin verildiği an (kullanıcı uygulamaya döndüğünde ya da tarayıcı
     onchange verdiğinde) arayüz KENDİLİĞİNDEN düzelir. Sayfa yenileme yok.
   ============================================================ */
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");
const KOK = path.join(__dirname, "..", "..");
const html = fs.readFileSync(path.join(KOK, "site/index.html"), "utf8");

let gecen = 0, kalan = 0; const hatalar = [];
const ok = (ad, kosul, ek) => {
  if (kosul) { gecen++; console.log("  ✓ " + ad); return true; }
  kalan++; hatalar.push(ad + (ek ? " → " + ek : ""));
  console.log("  ✗ " + ad + (ek ? " → " + ek : ""));
};

function sayfa() {
  const vc = new VirtualConsole(); vc.on("jsdomError", () => {});
  const dom = new JSDOM(html, { url: "https://analiz-merkezi.vercel.app/", virtualConsole: vc, runScripts: "outside-only" });
  const w = dom.window;
  w.requestAnimationFrame = cb => setTimeout(cb, 0);
  w.state = {
    user: { name: "Test", grade: "10" }, settings: { notifPermission: "default" },
    exams: [], questions: [], topics: {}, memory: {}, notifications: [],
    dailyTasks: { study: false, read: false, solve: false, date: null },
    streak: { count: 0 }, plan: {}, books: []
  };
  w.saveState = () => {}; w.toast = () => {};
  w.lucide = { createIcons() {} }; w.fetch = () => Promise.reject(new Error("ağ kapalı"));
  Array.from(w.document.querySelectorAll("script:not([src])"))
    .forEach(s => { try { w.eval(s.textContent || "") } catch (e) { /* */ } });
  return w;
}

function izin(w, deger) {
  const N = w.Notification || (w.Notification = function () {});
  Object.defineProperty(N, "permission", { value: deger, configurable: true, writable: true });
  N.requestPermission = () => Promise.resolve(deger);
  w.Notification = N;
}

(async () => {
  console.log("== 1) Kod tarafı: izin izleyicisi KURULU");
  ok("permissions.query kullanılıyor (onchange ile anlık)", /navigator\.permissions[^]{0,40}query/.test(html));
  ok("visibilitychange dinleniyor (Ayarlar'dan dönüş)", /addEventListener\("visibilitychange"/.test(html));
  ok("odak (focus) dinleniyor", /addEventListener\("focus"/.test(html));
  ok("izleyici açılışta başlatılıyor", /bildirimIzniIzle\(\)/.test(html));

  console.log("\n== 2) İzin ENGELLİ → kullanıcı Ayarlar'dan AÇTI → arayüz düzeldi");
  {
    const w = sayfa();
    izin(w, "denied");
    w.openSettings();
    const once = w.document.getElementById("bildirim-durum").textContent;
    ok("önce 'kapalı' yazıyor", /kapalı/i.test(once), once);

    /* Kullanıcı sistem ayarlarından izni açtı, uygulamaya döndü. */
    izin(w, "granted");
    w.document.dispatchEvent(new w.Event("visibilitychange"));
    Object.defineProperty(w.document, "visibilityState", { value: "visible", configurable: true });
    w.document.dispatchEvent(new w.Event("visibilitychange"));
    await new Promise(r => setTimeout(r, 120));

    const sonra = w.document.getElementById("bildirim-durum").textContent;
    /* İzin verildi; abonelik henüz kurulmadığı için dürüst metin
       "İzin verilmiş ama bu cihaz bağlı değil" olur. ÖNEMLİ OLAN:
       artık "izin verilmedi" DEMİYOR ve kullanıcıya yapacağı işi söylüyor. */
    ok("uygulama izni ANINDA gördü (sayfa yenilemeden)", /İzin verilmiş/i.test(sonra), sonra);
    ok("artık 'izin verilmedi' DEMİYOR (asıl şikayet)", !/izin verilmedi/i.test(sonra), sonra);
    ok("bağlı değilse yapılacak iş söyleniyor", /dokun|bağlı değil/i.test(sonra), sonra);
    const etiket = w.document.getElementById("notif-perm-label").textContent;
    ok("düğme etiketi de düzeldi", /açık/i.test(etiket), etiket);
    w.close();
  }

  console.log("\n== 3) Ters yön: izin VERİLMİŞKEN kapatıldı → arayüz düştü");
  {
    const w = sayfa();
    izin(w, "granted");
    w.__amPushAbone = true;   /* abonelik kurulu senaryosu */
    w.openSettings();
    ok("başta 'açık'", /açık/i.test(w.document.getElementById("bildirim-durum").textContent),
      w.document.getElementById("bildirim-durum").textContent);
    izin(w, "denied");
    w.document.dispatchEvent(new w.Event("visibilitychange"));
    await new Promise(r => setTimeout(r, 120));
    ok("kapatılınca 'kapalı' oldu", /kapalı/i.test(w.document.getElementById("bildirim-durum").textContent),
      w.document.getElementById("bildirim-durum").textContent);
    w.close();
  }

  console.log("\n== 4) İzin verilince abonelik kendiliğinden kuruluyor");
  {
    const w = sayfa();
    let cagrildi = 0;
    izin(w, "denied");
    w.bildirimIzniIzle();
    izin(w, "granted");
    w.AmPush = { otomatik: () => { cagrildi++; } };
    w.bildirimIzniTazele();
    await new Promise(r => setTimeout(r, 60));
    ok("izin açılınca abonelik tazelemesi çağrıldı", cagrildi > 0, String(cagrildi));
    w.close();
  }

  console.log("\n== 5) 'Geri getirmenin yolu' cihaza göre doğru yazılıyor");
  {
    ok("iOS sekmeye 'Ana Ekrana Ekle' deniyor",
      /Ana Ekrana Ekle/.test(html));
    ok("iOS kuruluya SİSTEM ayarları deniyor",
      /Telefon Ayarlar → Bildirimler → Analiz Merkezi/.test(html));
    ok("Android KURULUYA uygulama ayarları (Chrome menüsü değil)",
      /Uygulamalar → Analiz Merkezi → Bildirimler/.test(html));
  }

  console.log("\n" + "─".repeat(56));
  if (kalan) {
    console.log("✗ " + kalan + " kontrol kaldı (" + gecen + " geçti)");
    hatalar.forEach(h => console.log("  · " + h));
    process.exit(1);
  }
  console.log("izin geri getirme testleri — " + gecen + "/" + gecen + " geçti ✓");
  process.exit(0);
})();
