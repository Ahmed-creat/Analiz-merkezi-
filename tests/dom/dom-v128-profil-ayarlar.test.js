/* ============================================================
   v128 — PROFİL AYRI PENCERE + SADE AYARLAR (gerçek DOM)
   tests/dom/dom-v128-profil-ayarlar.test.js
   ------------------------------------------------------------
   KULLANICI:
     "boşver profil ayarlarda olmasın eskisi gibi olsun"
     "uygulamada ayarlarda, profilde hiç bir yazı olmasın
      bildirimde yazı olmasın profesyonel uygulamalarda hiçbiri yok"
     "Ayarlar içi ve profil içi düzenini profesyonelleştir"
   Ölçülen:
     1) Profil AYRI pencere olarak açılıyor (#pwa-profile-modal görünür).
     2) Ayarlar çekmecesinde profil bölümleri YOK; sadece "Profil" düğmesi var.
     3) Profil bölümleri (HESAP · OKULİZYON · VERİ) ayrı pencerede doluyor.
     4) Öğüt/açıklama cümlesi YOK (tek satırlık kısa etiketler).
     5) Bildirim gövdesinde yönlendirme cümlesi yok.
   ============================================================ */
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");
const KOK = path.join(__dirname, "..", "..");
const html = fs.readFileSync(path.join(KOK, "site/index.html"), "utf8");
const APP = fs.readFileSync(path.join(KOK, "site/app-pwa.js"), "utf8");

const vc = new VirtualConsole(); const jsHata = [];
vc.on("jsdomError", e => jsHata.push(String((e && e.message) || e)));
const dom = new JSDOM(html, { url: "https://analiz-merkezi.vercel.app/", pretendToBeVisual: true, virtualConsole: vc, runScripts: "outside-only" });
const { window } = dom, { document } = window;

window.state = {
  user: { name: "Ahmet İbrahim", grade: "10" },
  settings: { okulizyon: { ad: "AHMET İBRAHİM", okulNo: "1234", sinif: "10", il: "Gaziantep", ilce: "Şahinbey", okulAdi: "Akken Anadolu Lisesi" } },
  okulizyon: { pending: [], importedKeys: [], pulledAt: 0, durum: { kod: "ok", zaman: Date.now(), mesaj: "2 deneme" } },
  exams: [], questions: [], topics: {}, dailyTasks: { study: false, read: false, solve: false, date: null }
};
window.saveState = () => {};
window.toast = () => {};
window.escHtml = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
window.lucide = { createIcons() {} };
window.fetch = () => Promise.reject(new Error("ağ kapalı"));
let src = APP.replace(/^import .*$/gm, "");
src = 'window.SUPABASE_CONFIG={url:"",anonKey:""}; window.FIREBASE_CONFIG={}; window.FCM_VAPID_KEY="";\n' + src;
let modHata = null;
try { window.eval(src); } catch (e) { modHata = String(e && (e.stack || e.message)); }

const hazir = new Promise(r => { if (document.readyState === "complete") return r(); window.addEventListener("load", () => r()); setTimeout(r, 3000); });

(async () => {
  await hazir;
  let gecen = 0, kalan = 0; const hatalar = [];
  const ok = (ad, kosul, ek) => {
    if (kosul) { gecen++; console.log("  ✓ " + ad); return true; }
    kalan++; hatalar.push(ad + (ek ? " → " + ek : ""));
    console.log("  ✗ " + ad + (ek ? " → " + ek : ""));
  };

  console.log("== 1) Profil AYRI pencere ==");
  ok("modül hatasız yüklendi", !modHata, modHata && modHata.slice(0, 200));
  ok("profil kabı sayfada hazır", !!document.getElementById("pwa-profile-modal"));
  window.renderProfileModal();
  window.openProfileModal();
  await new Promise(r => setTimeout(r, 60));
  const kap = document.getElementById("pwa-profile-modal");
  ok("openProfileModal pencereyi AÇIYOR", kap && kap.style.display === "flex", kap && kap.style.display);
  window.closeProfileModal();
  ok("closeProfileModal pencereyi KAPATIYOR", kap && kap.style.display !== "flex");

  console.log("\n== 2) Ayarlar çekmecesi sade ==");
  const ayar = document.getElementById("settings-drawer");
  ok("ayarlarda profil bölümü YOK", !ayar.querySelector('[data-profil-grup]'));
  ok("ayarlarda 'Profil' düğmesi var", !!ayar.querySelector('[data-act="openProfile"]'));
  ok("ayarlarda HESAP/BİLGİLER başlığı YOK", !/^\s*HESAP\s*$/m.test(ayar.textContent) && !/BİLGİLER/.test(ayar.textContent));
  ok("ayarlar düğmeleri test edilebilir (GÖRÜNÜM/SINIF/BİLDİRİM var)",
    /GÖRÜNÜM/.test(ayar.textContent) && /SINIF/.test(ayar.textContent) && /BİLDİRİM/.test(ayar.textContent));

  console.log("\n== 3) Profil bölümleri doluyor ==");
  const hesap = document.getElementById("profil-hesap-icerik");
  const bilgi = document.getElementById("profil-bilgiler-icerik");
  const veri = document.getElementById("profil-veri-icerik");
  ok("HESAP dolu", (hesap.innerHTML || "").length > 30);
  ok("OKULİZYON dolu", (bilgi.innerHTML || "").length > 150);
  ok("ad kayıtlı değerle dolu", (document.getElementById("okz-ad") || {}).value === "AHMET İBRAHİM");
  ok("VERİ dolu", (veri.innerHTML || "").length > 40);
  ok("kasa durumu dürüstçe yazılı", /Açık|Kilitli|Kapalı/.test(veri.textContent));
  ok("'Kilitle' aç/kapa düğmesi YOK", !/data-act="kasaKilitle"/.test(veri.innerHTML));
  ok("bildirim durumu satırı profile taşındı", !!document.getElementById("pwa-push-durum"));

  console.log("\n== 4) Açıklama cümlesi yok ==");
  ok("profilde öğüt paragrafı yok",
    !/WhatsApp|kimse okuyamaz|bir kez girilir|eşitlenir|sunucuya hiç gitmez/.test(hesap.innerHTML + bilgi.innerHTML + veri.innerHTML));
  ok("ayarlarda 'Her sınıfın verisi ayrı' gibi açıklama yok", !/Her sınıfın verisi/.test(ayar.textContent));
  ok("ayarlarda 'İzin verdiğin an' açıklaması yok", !/İzin verdiğin an/.test(ayar.textContent));
  ok("ayarlarda 'Silme işlemleri cihazı ve bulutu' notu yok", !/cihazı ve bulutu birlikte/.test(ayar.textContent));

  console.log("\n== 5) Bildirim metni sade ==");
  ok("bildirim gövdesinde yönlendirme cümlesi YOK", !/Görevler → Bugün Ne Yapmalıyım/.test(html));
  ok("bildirimde sayaç cümlesi YOK", !/\+ " görev"/.test(html) && !/acil konu"\)/.test(html));
  ok("izin bandı tek satır", /Bildirimler kapalı/.test(html) && !/Bekleyen işin var/.test(html));

  window.close();
  console.log("\n──────────────────────────────────────────────────────────");
  console.log(kalan === 0
    ? "v128 profil/ayarlar — " + gecen + "/" + gecen + " DOM kontrolü geçti ✓"
    : "v128 profil/ayarlar — " + gecen + " geçti, " + kalan + " kaldı ✗\n  - " + hatalar.join("\n  - "));
  process.exit(kalan === 0 ? 0 : 1);
})();
