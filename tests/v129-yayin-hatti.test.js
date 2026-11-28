/* ============================================================
   v129 — YAYIN HATTI SÖZLEŞMESİ (kalıcı çözümün kilidi)
   ============================================================
   KULLANICI: "Promote ettim, ayrıca kalıcı çözümü de yap"
   KULLANICI: "İyide git bölümünde branch yok ki sadece depo var"

   ÖLÇÜLEN DÜZEN (tahmin değil):
     • Vercel projesinde Root Directory = deploy/, Production Branch = main
     • Bu yüzden arayüzde "branch" seçimi görünmüyor; proje DEPOYA bağlı.
     • main'e merge → elle promote OLMADAN production'a çıktı:
       3a4c223 merge → canlı PWA_SURUM = "v129-main-kaynak" (doğrulandı).

   v129'da BUILD BİR KEZ KIRILDI, sebebi bu testin kilitlediği hataydı:
     build.sh sabit olarak main'i klonluyordu. arena dalı push edilince
     Vercel o build'i koştu ama main'de o an henüz site/ YOKTU (35 sn fark)
     → "cp: cannot stat .../site/." → deployment failure.

   ÇÖZÜM: dal SABİT DEĞİL, build'in kendisine sorulur.
   ============================================================ */
"use strict";
const fs = require("fs"), path = require("path");
const KOK = path.join(__dirname, "..");
const B = fs.readFileSync(path.join(KOK, "deploy", "build.sh"), "utf8");

let gecen = 0; const hatalar = [];
const ok = (ad, kosul, ek) => {
  if (kosul) { gecen++; console.log("  ✓ " + ad); }
  else { hatalar.push(ad + (ek ? " → " + ek : "")); console.log("  ✗ " + ad + (ek ? " → " + ek : "")); }
};

console.log("\n== 1) Dal seçimi: sabit dal adı YOK ==");
ok("main'e sabitlenmiş klon YOK (v129 build kırılmasının sebebi)",
  !/BRANCH="\$\{SITE_BRANCH:-main\}"/.test(B));
ok("SITE_BRANCH elle geri dönüş yolu var", /SITE_BRANCH:-/.test(B) && /BRANCH="\$SITE_BRANCH"/.test(B));
ok("build bu build'in kendi dalını kullanıyor (VERCEL_GIT_COMMIT_REF)",
  /VERCEL_GIT_COMMIT_REF/.test(B));
ok("Vercel yoksa main'e düşüyor", /BRANCH="main"/.test(B));

console.log("\n== 2) Canlı koruması ==");
ok("production build'i yalnız main'den beslenir",
  /VERCEL_ENV.*=.*"production".*&&.*BRANCH.*!=.*"main"/.test(B));
ok("çalışma dalı production'a bağlanırsa main'e sabitlenir",
  /UYARI: production build/.test(B));

console.log("\n== 3) site/ yoksa sessiz kırılma YOK ==");
ok("site/ yokken açık hata + çıkış kodu", /\[ ! -d "\$KAYNAK\/site" \]/.test(B) && /exit 1/.test(B));
ok("hata mesajı çözüm öneriyor", /SITE_BRANCH=main/.test(B));

console.log("\n== 4) Yayın paketi tek kaynaktan ==");
ok("site/ klasörü kopyalanıyor", /cp -a "\$KAYNAK\/site\/\." out\//.test(B));
ok("node_modules yayına sızmıyor", /rm -rf out\/node_modules/.test(B));
ok("çıktı kontrolü var (app-pwa.js)", /test -f out\/app-pwa\.js/.test(B));
ok("sürüm damgası build logunda görünüyor", /Yayın sürümü:/.test(B));

console.log("\n== 5) Depo gerçekten hizalı (main = yayın kaynağı) ==");
ok("deploy/build.sh depoda var", fs.existsSync(path.join(KOK, "deploy", "build.sh")));
ok("deploy/vercel.json build'i bash build.sh ile koşuyor",
  /"buildCommand":\s*"bash build\.sh"/.test(fs.readFileSync(path.join(KOK, "deploy", "vercel.json"), "utf8")));
ok("site/ yayın kaynağı duruyor", fs.existsSync(path.join(KOK, "site", "index.html")));
ok("kök sw.js ARŞİVDE (iki kopya ayrışmasın)",
  fs.existsSync(path.join(KOK, "arsiv", "site-eski-pwa", "sw.js")) &&
  !fs.existsSync(path.join(KOK, "sw.js")));

console.log("\n" + "─".repeat(56));
if (hatalar.length) {
  console.log("✗ " + hatalar.length + " kontrol kaldı (" + gecen + " geçti)");
  hatalar.forEach((h) => console.log("  · " + h));
  process.exit(1);
}
console.log("yayın hattı testleri — " + gecen + "/" + gecen + " geçti ✓");
