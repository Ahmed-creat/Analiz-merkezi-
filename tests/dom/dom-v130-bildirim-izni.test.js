/* ============================================================
   v130 — BİLDİRİM İZNİ: "izin ver" bir daha gelmiyor (gerçek DOM)
   tests/dom/dom-v130-bildirim-izni.test.js
   ------------------------------------------------------------
   KULLANICI:
     "Uygulamada bildirim izni sorunu var. Başta verilmemişse ayarlarda
      da bildirim izni yok. Mesela 3ba8fef5 ile başlayan UID li kullanıcı
      bu durumu yaşıyor. Neden izin ver sadece en başta geliyor?"

   ÖLÇÜLEN (Supabase, canlı veri):
     • 3ba8fef5-c67a-4d6b-aa10-f1deb25befbc → push_abonelikleri'nde 0 satır
     • Genel: 6 kullanıcıdan yalnız 2'sinde aktif abonelik

   KÖK NEDEN:
     Tarayıcı izni BİR KEZ sorar; reddedilirse/atlanırsa
     Notification.permission kalıcı "denied"/"default" kalır ve
     requestPermission() bir daha pencere AÇMAZ.

   ÇÖZÜLDÜĞÜ ÖLÇÜLEN 2 HATA:
     1) openSettings() yalnız updateBildirimDurum() çağırıyordu;
        DÜĞME ETİKETİ (notif-perm-label) hiç tazelenmiyordu → kullanıcı izin
        verse bile "Bildirim İzni İste" yazıyordu = "ayarlarda izin yok".
     2) Etiket her durumda aynı metni yazıyordu; engellenmiş kullanıcıya
        yapabileceği bir şey söylenmiyordu (sessiz başarısızlık).
   ============================================================ */
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");
const KOK = path.join(__dirname, "..", "..");
const html = fs.readFileSync(path.join(KOK, "site/index.html"), "utf8");

const vc = new VirtualConsole();
vc.on("jsdomError", () => {});
const dom = new JSDOM(html, {
  url: "https://analiz-merkezi.vercel.app/",
  virtualConsole: vc, runScripts: "outside-only"
});
const { window } = dom, { document } = window;

window.state = {
  user: { name: "Test", grade: "10" },
  settings: { notifPermission: "default" },
  exams: [], questions: [], topics: {}, memory: {},
  dailyTasks: { study: false, read: false, solve: false, date: null },
  notifications: [], streak: { count: 0 }, plan: {}, books: []
};
window.saveState = () => {};
window.toast = () => {};
window.lucide = { createIcons() {} };
window.fetch = () => Promise.reject(new Error("ağ kapalı"));

/* index.html'in KENDİ inline scriptini elle çalıştır (jsdom outside-only
   modunda sayfa scriptini koşmaz; app-pwa.js zaten ayrı dosya). */
const betikler = Array.from(document.querySelectorAll("script:not([src])"));
let modHata = null;
for (const s of betikler) {
  const kod = s.textContent || "";
  if (!kod.trim()) continue;
  try { window.eval(kod); } catch (e) { modHata = modHata || String(e && (e.stack || e.message)); }
}
window.__modHata = modHata;

const hazir = new Promise(r => {
  if (document.readyState === "complete") return r();
  window.addEventListener("load", () => r());
  setTimeout(r, 3000);
});

let gecen = 0, kalan = 0; const hatalar = [];
const ok = (ad, kosul, ek) => {
  if (kosul) { gecen++; console.log("  ✓ " + ad); return true; }
  kalan++; hatalar.push(ad + (ek ? " → " + ek : ""));
  console.log("  ✗ " + ad + (ek ? " → " + ek : ""));
};

/* Tarayıcı iznini taklit et: Notification.permission yazılabilir olsun. */
function izinAyarla(deger) {
  const N = window.Notification || (window.Notification = function () {});
  Object.defineProperty(N, "permission", { value: deger, configurable: true, writable: true });
  N.requestPermission = () => Promise.resolve(deger);
  window.Notification = N;
}

(async () => {
  await hazir;

  console.log("== 0) Sayfa kodu yüklendi");
  ok("index.html scripti hatasız çalıştı", typeof window.openSettings === "function",
    String(window.__modHata || "openSettings yok").slice(0, 160));

  console.log("\n== 1) Ayarlar açılınca etiket TAZELENİYOR (asıl hata)");
  const etiket = document.getElementById("notif-perm-label");
  ok("etiket öğesi sayfada var", !!etiket);

  izinAyarla("granted");
  window.openSettings();
  ok("izin VERİLMİŞSE ayarlar 'açık' yazıyor",
    /açık/i.test(etiket.textContent), etiket.textContent);
  ok("izin verilmişken 'İste' yazmıyor (izin verildi görünüyor)",
    !/isteyin|iste/i.test(etiket.textContent), etiket.textContent);

  izinAyarla("default");
  window.openSettings();
  ok("izin VERİLMEMİŞSE 'aç' çağrısı var",
    /aç/i.test(etiket.textContent), etiket.textContent);

  izinAyarla("denied");
  window.openSettings();
  ok("izin ENGELLİYSE 'kapalı' + nasıl açılır yazıyor",
    /kapalı/i.test(etiket.textContent), etiket.textContent);
  ok("engelliyken yanlışlıkla 'Bildirim İzni İste' yazmıyor",
    !/İzni İste/i.test(etiket.textContent), etiket.textContent);

  console.log("\n== 2) Durum satırı yapılabilecek işi yazıyor");
  const durum = document.getElementById("bildirim-durum");
  izinAyarla("denied");
  window.openSettings();
  /* v131 — adres yazma kaldırıldı: cihaza göre YOL yazılıyor (mobil testi
     dom-v131'de). Burada yalnız 'sessiz kalmıyor' kuralı doğrulanır. */
  ok("durum satırı boş değil (sessiz başarısızlık yok)",
    String(durum.textContent || "").trim().length > 10, durum.textContent);
  ok("durum satırı cihaza göre yol veriyor (bildirimNasilAc)",
    /cihaz|Ayarlar|kilit/i.test(durum.textContent), durum.textContent);

  console.log("\n== 3) Ayar açılışı iki tazeleyiciyi de çağırıyor (regresyon kilidi)");
  const src = html;
  const bas = src.indexOf("function openSettings()");
  const blok = bas >= 0 ? src.slice(bas, src.indexOf("function closeSettings", bas)) : "";
  ok("openSettings bulundu", blok.length > 0);
  ok("openSettings updateBildirimDurum() çağırıyor", /updateBildirimDurum\(\)/.test(blok));
  ok("openSettings updateNotifPermLabel() çağırıyor", /updateNotifPermLabel\(\)/.test(blok));

  console.log("\n== 4) İzin isteği yalnız DOKUNUŞLA (tarayıcı kuralı)");
  const acilis = src.slice(0, src.indexOf("function requestNotifPermission"));
  ok("sayfa açılışında kendiliğinden izin istenmiyor",
    !/Notification\.requestPermission\(\s*\)/.test(acilis));
  ok("izin isteği düğmeye bağlı (toggleNotifPermission)",
    /case "toggleNotifPermission": requestNotifPermission\(\);/.test(src));

  console.log("\n== 5) Abonelik için oturum şartı korunuyor");
  const push = fs.readFileSync(path.join(KOK, "site/push-bildirim.js"), "utf8");
  ok("oturum yoksa abonelik kaydedilmiyor (veri sahibi belli olsun)",
    /if \(!u\) return \{ ok: false, neden: "oturum yok" \}/.test(push));
  ok("izin yoksa abonelik sessizce kurulmuyor", /Bildirim izni verilmemiş/.test(push));

  console.log("\n" + "─".repeat(56));
  if (kalan) {
    console.log("✗ " + kalan + " kontrol kaldı (" + gecen + " geçti)");
    hatalar.forEach(h => console.log("  · " + h));
    process.exit(1);
  }
  console.log("bildirim izni testleri — " + gecen + "/" + gecen + " geçti ✓");
  window.close();
})();
