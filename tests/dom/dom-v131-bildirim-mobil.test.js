/* ============================================================
   v131 — BİLDİRİM İZNİ YOLU CİHAZA GÖRE (gerçek DOM)
   tests/dom/dom-v131-bildirim-mobil.test.js
   ------------------------------------------------------------
   KULLANICI: "İyide mobilde yok ki."

   ÖLÇÜM: v130'da engellenmiş kullanıcıya şu yazılıyordu:
     "adres çubuğundaki kilit simgesi → Site ayarları → Bildirimler → İzin ver"
   Bu MASAÜSTÜ yoludur. Mobil tarayıcıda adres çubuğunda kilit simgesi
   YOKTUR → kullanıcı arıyor, bulamıyor, izin veremiyor.

   KURAL: her cihaz YALNIZ kendi gerçek yolunu görmeli.
     • Android (Chrome)  → ⋮ → Ayarlar → Site ayarları → Bildirimler
     • Android (kurulu)  → Telefon Ayarlar → Uygulamalar → Analiz Merkezi
     • iOS               → Ayarlar → Bildirimler → Analiz Merkezi
     • Masaüstü          → adres çubuğundaki kilit simgesi
   ============================================================ */
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");
const KOK = path.join(__dirname, "..", "..");
const html = fs.readFileSync(path.join(KOK, "site/index.html"), "utf8");
const APP = fs.readFileSync(path.join(KOK, "site/app-pwa.js"), "utf8");

const UA = {
  android: "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  ios: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1",
  masaustu: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
};

let gecen = 0, kalan = 0; const hatalar = [];
const ok = (ad, kosul, ek) => {
  if (kosul) { gecen++; console.log("  ✓ " + ad); return true; }
  kalan++; hatalar.push(ad + (ek ? " → " + ek : ""));
  console.log("  ✗ " + ad + (ek ? " → " + ek : ""));
};

/* Her cihaz için temiz bir sayfa kur, izni "denied" yap, durumu oku. */
function cihazdaDene(cihaz, kurulu) {
  const vc = new VirtualConsole(); vc.on("jsdomError", () => {});
  const dom = new JSDOM(html, {
    url: "https://analiz-merkezi.vercel.app/",
    virtualConsole: vc, runScripts: "outside-only"
  });
  const w = dom.window;
  /* jsdom "userAgent" seçeneğini yok sayıyor → navigator'ı elle değiştir. */
  Object.defineProperty(w.navigator, "userAgent", { value: UA[cihaz], configurable: true });
  if (kurulu) {
    Object.defineProperty(w.navigator, "standalone", { value: true, configurable: true });
    w.matchMedia = q => ({ matches: /standalone/.test(q), addListener() {}, removeListener() {} });
  } else {
    w.matchMedia = q => ({ matches: false, addListener() {}, removeListener() {} });
  }
  w.state = {
    user: { name: "Test", grade: "10" }, settings: { notifPermission: "default" },
    exams: [], questions: [], topics: {}, memory: {}, notifications: [],
    dailyTasks: { study: false, read: false, solve: false, date: null },
    streak: { count: 0 }, plan: {}, books: []
  };
  w.saveState = () => {}; w.toast = () => {};
  w.lucide = { createIcons() {} }; w.fetch = () => Promise.reject(new Error("ağ kapalı"));
  w.requestAnimationFrame = cb => setTimeout(cb, 0);
  Array.from(w.document.querySelectorAll("script:not([src])"))
    .forEach(s => { try { w.eval(s.textContent || "") } catch (e) { /* */ } });

  const N = w.Notification || (w.Notification = function () {});
  Object.defineProperty(N, "permission", { value: "denied", configurable: true });
  N.requestPermission = () => Promise.resolve("denied");
  w.Notification = N;

  const y = w.bildirimNasilAc();
  const durum = w.document.getElementById("bildirim-durum");
  w.openSettings();
  const metin = (durum && durum.textContent) || "";
  const sonuc = { nasil: (y.metin + " " + y.nasil), metin, tur: w.cihazTuru() };
  w.close();
  return sonuc;
}

console.log("== 1) Android (Chrome, kurulu DEĞİL)");
{
  const r = cihazdaDene("android", false);
  ok("cihaz Android olarak tanındı", r.tur === "android", r.tur);
  ok("Chrome menüsü yolu veriliyor (⋮ → Site ayarları)", /Site ayarları/i.test(r.nasil), r.nasil);
  ok("MASAÜSTÜ kilidi ÖNERİLMİYOR", !/adres çubuğundaki kilit/i.test(r.nasil), r.nasil);
  ok("durum satırı da aynı yolu yazıyor", /Site ayarları/i.test(r.metin), r.metin);
}

console.log("\n== 2) Android (Ana Ekrana eklenmiş uygulama)");
{
  const r = cihazdaDene("android", true);
  ok("kurulu uygulamada telefon Ayarları yolu", /Uygulamalar/i.test(r.nasil), r.nasil);
  ok("uygulama adı geçiyor (Analiz Merkezi)", /Analiz Merkezi/.test(r.nasil), r.nasil);
  ok("Chrome menüsü ÖNERİLMİYOR (kuruluda işe yaramaz)", !/Site ayarları/i.test(r.nasil), r.nasil);
}

console.log("\n== 3) iPhone");
{
  const r = cihazdaDene("ios", true);
  ok("cihaz iOS olarak tanındı", r.tur === "ios", r.tur);
  ok("iOS sistem Ayarlar yolu veriliyor", /Ayarlar → Bildirimler/i.test(r.nasil), r.nasil);
  ok("tarayıcı tarif edilmiyor (iOS izin vermez)", !/kilit simgesi|Site ayarları/i.test(r.nasil), r.nasil);
}

console.log("\n== 4) Masaüstü (yalnız burada kilit simgesi var)");
{
  const r = cihazdaDene("masaustu", false);
  ok("masaüstünde kilit simgesi yolu", /kilit simgesi/i.test(r.nasil), r.nasil);
  /* Masaüstü metni "Site ayarları" içerir (kilit simgesi → Site ayarları).
     Karışmaması gereken MOBİL işaretler: ⋮ menüsü, Uygulamalar listesi. */
  ok("masaüstüne mobil menü karışmıyor", !/⋮|Uygulamalar →/i.test(r.nasil), r.nasil);
}

console.log("\n== 5) Hiçbir metin yanlış cihaza yol göstermiyor");
{
  const a = cihazdaDene("android", false).nasil;
  const i = cihazdaDene("ios", true).nasil;
  const m = cihazdaDene("masaustu", false).nasil;
  ok("Android metni ≠ masaüstü metni", a !== m);
  ok("iOS metni ≠ masaüstü metni", i !== m);
  ok("iOS metni ≠ Android metni", i !== a);
}

console.log("\n== 6) Profil penceresi de cihaza göre (app-pwa.js)");
{
  ok("profil, index.html'in cihaz mantığını kullanıyor",
    /window\.bildirimNasilAc/.test(APP));
  ok("profilden masaüstü kilidi metni KALDIRILDI",
    !/Adres çubuğundaki kilit simgesi → Bildirimler → İzin ver/.test(APP));
}

console.log("\n" + "─".repeat(56));
if (kalan) {
  console.log("✗ " + kalan + " kontrol kaldı (" + gecen + " geçti)");
  hatalar.forEach(h => console.log("  · " + h));
  process.exit(1);
}
console.log("mobil bildirim izni testleri — " + gecen + "/" + gecen + " geçti ✓");
