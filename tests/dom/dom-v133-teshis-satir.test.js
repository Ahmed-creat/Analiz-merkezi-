/* ============================================================
   v133 — TEŞHİS SATIRI: bildirim hangi adımda takıldı? (gerçek DOM)
   tests/dom/dom-v133-teshis-satir.test.js
   ------------------------------------------------------------
   KULLANICI: "İyide kullanıcı bugün saat 11 de de girmiş."

   ÖLÇÜM (Supabase):
     auth.sessions → 3ba8fef5… son oturum 2026-11-29 09:49 UTC (TR 12:49)
     push_abonelikleri → aynı kullanıcı için 0 satır
   Yani kullanıcı GERÇEKTEN giriyor; önceki "hiç girmemiş" çıkarımım yanlıştı.
   Abonelik hiç oluşmamış → sunucu bu cihazı tanımıyor → bildirim gitmiyor.

   SORUN: hangi adımda takıldığı kullanıcıya HİÇ söylenmiyordu.
     izin → abonelik → sunucu kaydı
   v133 bu üç halkayı tek satırda yazıyor (teknik jargon yok).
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

const vc = new VirtualConsole(); vc.on("jsdomError", () => {});
const dom = new JSDOM(html, { url: "https://analiz-merkezi.vercel.app/", virtualConsole: vc, runScripts: "outside-only" });
const w = dom.window;
w.requestAnimationFrame = cb => setTimeout(cb, 0);
w.state = {
  user: { name: "Test", grade: "10" }, settings: { notifPermission: "default" },
  exams: [], questions: [], topics: {}, memory: {}, notifications: [],
  dailyTasks: {}, streak: { count: 0 }, plan: {}, books: []
};
w.saveState = () => {}; w.toast = () => {}; w.lucide = { createIcons() {} };
w.fetch = () => Promise.reject(new Error("ağ kapalı"));
Array.from(w.document.querySelectorAll("script:not([src])"))
  .forEach(s => { try { w.eval(s.textContent || "") } catch (e) { /* */ } });

const N = w.Notification || (w.Notification = function () {});
function durum(izin, abone, kayitNedeni) {
  Object.defineProperty(N, "permission", { value: izin, configurable: true });
  w.__amPushAbone = abone;
  w.AmPush = kayitNedeni
    ? { sonKayitHatasi: () => ({ zaman: Date.now(), neden: kayitNedeni }) }
    : { sonKayitHatasi: () => null };
  w.bildirimTeshisSatiri();
  return (w.document.getElementById("bildirim-teshis-satir").textContent || "").trim();
}

console.log("== 1) Teşhis satırı Ayarlar'da var");
ok("kap sayfada mevcut", !!w.document.getElementById("bildirim-teshis-satir"));
ok("Ayarlar çekmecesinin içinde", !!w.document.querySelector("#settings-drawer #bildirim-teshis-satir"));

console.log("\n== 2) Üç halka ayrı ayrı söyleniyor");
{
  const a = durum("denied", false, null);
  ok("izin kapalı → 'tarayıcı izni kapalı'", /tarayıcı izni kapalı/i.test(a), a);

  const b = durum("default", false, null);
  ok("izin verilmemiş → 'izin henüz verilmedi'", /izin henüz verilmedi/i.test(b), b);

  const c = durum("granted", false, null);
  ok("izin var + abonelik yok → 'cihaz sunucuya bağlanmadı'",
    /sunucuya bağlanmadı/i.test(c), c);

  const d = durum("granted", true, "RLS ihlali");
  ok("izin var + kayıt hatalı → 'kayıt başarısız'", /kayıt başarısız/i.test(d), d);

  const e2 = durum("granted", true, null);
  ok("her şey tamam → 'cihaz sunucuya bağlı ✓'", /bağlı/i.test(e2) && /✓/.test(e2), e2);
}

console.log("\n== 3) Kullanıcıya teknik jargon yok");
{
  const metinler = [
    durum("denied", false, null), durum("default", false, null),
    durum("granted", false, null), durum("granted", true, "x"), durum("granted", true, null)
  ].join(" ");
  ok("VAPID/endpoint/p256dh gibi terim YOK",
    !/VAPID|endpoint|p256dh|subscription|token/i.test(metinler), metinler);
  ok("her durumda yapılacak iş söyleniyor",
    metinler.split("Durum:").filter(Boolean).every(s => /izle|dokun|yenile|✓/.test(s)));
}

console.log("\n== 4) Kayıt hatası artık Ayarlar'da görünüyor (sessiz değil)");
{
  Object.defineProperty(N, "permission", { value: "granted", configurable: true });
  w.__amPushAbone = true;
  w.AmPush = { sonKayitHatasi: () => ({ zaman: Date.now(), neden: "RLS" }) };
  w.openSettings();
  const ana = w.document.getElementById("bildirim-durum").textContent;
  ok("durum satırı kayıt hatasını yazıyor", /başarısız/i.test(ana), ana);
  ok("yalan 'açık ✓' DEMİYOR", !/açık ✓/.test(ana), ana);
}

console.log("\n" + "─".repeat(56));
if (kalan) {
  console.log("✗ " + kalan + " kontrol kaldı (" + gecen + " geçti)");
  hatalar.forEach(h => console.log("  · " + h));
  process.exit(1);
}
console.log("teşhis satırı testleri — " + gecen + "/" + gecen + " geçti ✓");
process.exit(0);
