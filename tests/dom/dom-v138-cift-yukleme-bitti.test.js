#!/usr/bin/env node
/* ============================================================
   v138 — İKİ KULLANICI BİLDİRİMİ, İKİ KÖK NEDEN, KOŞTURULARAK ÖLÇÜM

   1) "Biyoloji 3.2'de 5 soruluk testte yalnız 3 soru geliyor, sonra
      2 boşun var diyor."
      ÖLÇÜLEN KÖK NEDEN: site/index.html'in kuyruğunda ilk </html>
      işaretinden SONRA yarım kalmış yinelenen bir parça vardı
      ("-bul.js\">{script}" diye başlayan artık). Tarayıcı, kapanış
      işaretinden sonraki <script> etiketlerini de gövdeye ekleyip
      çalıştırır; böylece bkt-engine.js İKİ KEZ yükleniyordu. Her kopya
      kendi tıklama dinleyicisini kaydedince "İleri" her dokunuşta iki
      adım atlıyordu: öğrenci 1-3-5. soruları görüyor, 2 ve 4 hiç
      açılmadan boş sayılıyordu (jsdom kanıtı: 1 tıklama → idx 2).

   2) "Bitti düğmesini yine göremedim, tıklanınca oluyor mu?"
      Düğme yalnız Günlük Görevler satırında, silik küçük bir düğmeydi.
      Takvim gün detayında ve ajanda satırında hiç yoktu.
      v138: düğme birincil (mavi, kalın) + bugünün oturumunda gün
      detayında ve ajandada da görünür; tıklama aynı prepTamamla
      akışından geçer (kayıt + yeniden çizim).

   Düzeltmeler:
   - index.html kuyruğu temizlendi (tek </html>, tek motor etiketi).
   - bkt-engine install() pencere düzeyi tekil kilit (__bktKurulu);
     dosya yanlışlıkla iki kez yüklense bile dinleyiciler bir kez kurulur.

   Çalıştır: node tests/dom/dom-v138-cift-yukleme-bitti.test.js
   ============================================================ */
const fs = require("fs");
const path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");

const ROOT = path.join(__dirname, "../..");
const htmlPath = path.join(ROOT, "site/index.html");
const html = fs.readFileSync(htmlPath, "utf8");
const bktPath = path.join(ROOT, "site/bkt-engine.js");
const bkt = fs.readFileSync(bktPath, "utf8");
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

let gecen = 0, kalan = 0;
const hatalar = [];
function ok(ad, kosul, ayrinti) {
  if (kosul) { gecen++; console.log("  ✓ " + ad); return true; }
  kalan++; hatalar.push(ad + (ayrinti ? " → " + ayrinti : ""));
  console.log("  ✗ " + ad + (ayrinti ? " → " + ayrinti : ""));
  return false;
}

/* ============================================================
   A) HTML YAPISI — tek kapanış, tek motor etiketi
   ============================================================ */
console.log("\n== A) Sayfa kuyruğu temiz ==");
{
  const kapanislar = html.match(/<\/html>/g) || [];
  ok("tek </html> işareti var", kapanislar.length === 1, "adet=" + kapanislar.length);
  const ilkKapanis = html.indexOf("</html>");
  const kuyruk = html.slice(ilkKapanis + "</html>".length);
  ok("</html> sonrası artık <script> yok", kuyruk.indexOf("<script") < 0 && kuyruk.trim() === "",
    JSON.stringify(kuyruk.slice(0, 60)));
  const motorEtiketleri = html.match(/src="bkt-engine\.js"/g) || [];
  ok("bkt-engine.js etiketi tam bir kez", motorEtiketleri.length === 1, "adet=" + motorEtiketleri.length);
}

/* ============================================================
   Ortak ortam: motor İKİ KEZ yüklenmiş gibi (eski canlı hâli simüle)
   + tam akış + Bitti düğmesi gözlemleri tek senaryoda koşulur.
   ============================================================ */
function makeEnv() {
  const dom = new JSDOM(html, {
    url: "https://x/",
    virtualConsole: new VirtualConsole(),
    runScripts: "outside-only"
  });
  const w = dom.window;
  w.eval(blocks[0]);
  w.eval(blocks[1] + "\n" + bkt + "\n" + bkt + `
    document.dispatchEvent(new Event("DOMContentLoaded"));
    state.user = { name: "A", grade: "10" };
    state.settings = { okz: {} };
    state.topics = {}; state.questions = []; state.notifications = [];
    state.memory = {}; state.dailyTasks = { study: false, read: false, solve: false, date: null };
    state.exams = []; state.prepTamamlanan = {};
    const konularV138 = [
      "Biyoloji > Hücre", "Biyoloji > Kalıtım", "Biyoloji > Ekosistem",
      "Biyoloji > Sinir Sistemi", "Biyoloji > Sindirim Sistemi", "Biyoloji > Genetik"
    ];
    state.plan = {
      targetDate: "2026-12-20", targetNet: 95,
      schoolExams: [{ id: "bio1", lesson: "Biyoloji", date: "2027-01-04", time: "09:10", topics: konularV138 }],
      examTime: "09:10"
    };
    localStorage.removeItem("am_hazirlik_sabit_v1");
    todayStr = function () { return "2026-12-21"; };
    hazirlikPlani();   // pinler: ilk oturum 22.12

    var __tick = function(){ return new Promise(function(r){ setTimeout(r, 10); }); };
    var __modalKur = function(){
      var eski = document.getElementById("bkt-test-modal"); if (eski) eski.remove();
      var modal = document.createElement("div"); modal.id = "bkt-test-modal"; document.body.appendChild(modal);
      modal._bktTopicKey = "Test > Konu"; modal._bktPoolId = "testpool"; modal._bktMode = "precheck"; modal._bktKonuAdi = "Konu";
      modal._bktQuestions = [1,2,3,4,5].map(function(n){
        return { soru_id: "s"+n, metin: "Soru "+n+" metni", secenekler: ["a","b","c","d"], dogru_index: 1, cozum: "çözüm "+n, alt_beceri: "beceri"+n };
      });
      modal._bktAnswers = ["","","","",""]; modal._bktIdx = 0; modal._bktHatali = {};
      modal.innerHTML = '<button type="button" data-bkt-next>İleri</button>';
      return modal;
    };
    var __senaryo = async function(){
      const out = {};
      /* B) ÇİFT yüklemede bile tek adım: 1 tıklama → Soru 2/5 */
      let modal = __modalKur();
      modal.querySelector("[data-bkt-next]").click(); await __tick();
      out.b_idx1 = modal._bktIdx;
      out.b_baslik = (modal.textContent.match(/Soru \\d+ \\/ \\d+/) || [])[0] || "";
      /* işaret kaydı: doğru şık (değer "1") seçilince cevap dizisine yazılmalı */
      const inp = modal.querySelector('input[data-bkt-secim="1"]');
      out.b_radioVar = !!inp;
      if (inp) { inp.click(); await __tick(); }
      out.b_cevap1 = modal._bktAnswers[1];

      /* C) Tam akış: her soruda doğruyu işaretle, İleri'ye bas → 5/5, boş yok.
         İlk çizim, değişim dinleyicisinin ilk radyo tıklamasıyla tetiklenir
         (gerçek akışta testi openMiniTest çizer; burada modal elle kuruldu). */
      modal = __modalKur();
      const ilkRadyo = document.createElement("input");
      ilkRadyo.type = "radio"; ilkRadyo.setAttribute("data-bkt-secim", "1"); ilkRadyo.value = "1";
      modal.appendChild(ilkRadyo); ilkRadyo.click(); await __tick();
      const gosterilen = [];
      for (let adim = 0; adim < 6; adim++){
        const baslik = (modal.textContent.match(/Soru \\d+ \\/ \\d+/) || [])[0];
        if (!baslik) break;
        gosterilen.push(baslik);
        const q = modal._bktQuestions[modal._bktIdx];
        const r = modal.querySelector('input[data-bkt-secim="' + q.dogru_index + '"]');
        if (r) { r.click(); await __tick(); }
        const btn = modal.querySelector("[data-bkt-next]");
        if (!btn) break;
        btn.click(); await __tick();
      }
      out.c_gosterilen = gosterilen;
      out.c_sonMetin = modal.textContent.replace(/\\s+/g, " ").slice(0, 200);
      out.c_bosKelime = (modal.textContent.match(/Boş/g) || []).length;

      /* D) Bitti düğmesi: görev satırı + gün detayı + ajanda + tıklama */
      todayStr = function () { return "2026-12-22"; };
      state.prepTamamlanan = {};
      currentPage = "tasks";
      renderTasks(document.getElementById("main-content"));
      const gorevBtn = document.querySelector('[data-act="prepTamamla"]');
      out.d_gorevBtnVar = !!gorevBtn;
      out.d_gorevBtnSinif = gorevBtn ? gorevBtn.getAttribute("class") : "";
      out.d_gorevAnahtar = gorevBtn ? gorevBtn.getAttribute("data-keys") : "";

      calSelected = "2026-12-22";
      const detayHTML = renderCalDetailHTML(calendarEventMap());
      out.d_detayBtnVar = detayHTML.indexOf('data-act="prepTamamla"') >= 0;
      const ajandaHTML = renderAgendaHTML(calendarEventMap());
      out.d_ajandaBtnVar = ajandaHTML.indexOf('data-act="prepTamamla"') >= 0;

      /* gün detayındaki düğmeye gerçek tıklama */
      const host = document.getElementById("main-content");
      host.innerHTML = detayHTML;
      currentPage = "planning";
      const detayBtn = host.querySelector('[data-act="prepTamamla"]');
      out.d_detayBtnBulundu = !!detayBtn;
      if (detayBtn) detayBtn.click();
      await __tick();
      out.d_kayit = out.d_gorevAnahtar ? (state.prepTamamlanan[out.d_gorevAnahtar] || "") : "";
      const detay2 = renderCalDetailHTML(calendarEventMap());
      out.d_sonraBtnVar = detay2.indexOf('data-act="prepTamamla"') >= 0;
      out.d_sonraNotuVar = detay2.indexOf("tamamlandı işaretlendi") >= 0;
      window.__out = out;
    };
    __senaryo();
  `);
  return dom;
}

const dom = makeEnv();
const iv = setInterval(() => {
  if (dom.window.__out) {
    clearInterval(iv);
    const o = dom.window.__out;
    console.log("\n== B) Çift yükleme emniyet kilidi ==");
    ok("1 tıklama ile yalnız 1 adım (idx=1)", o.b_idx1 === 1, "idx=" + o.b_idx1);
    ok("başlık Soru 2 / 5", o.b_baslik === "Soru 2 / 5", o.b_baslik);
    ok("şıkları işaretlenebiliyor (radio var)", o.b_radioVar === true);
    ok("işaret cevap dizisine yazıldı", o.b_cevap1 === "1", JSON.stringify(o.b_cevap1));

    console.log("\n== C) Beş sorunun beşi de görünüyor ==");
    ok("görüntülenen başlıklar ardışık 1..5",
      JSON.stringify(o.c_gosterilen) === JSON.stringify(["Soru 1 / 5", "Soru 2 / 5", "Soru 3 / 5", "Soru 4 / 5", "Soru 5 / 5"]),
      JSON.stringify(o.c_gosterilen));
    ok("sonuç 5/5 doğru", /5\/5/.test(o.c_sonMetin), o.c_sonMetin);
    ok("sonuçta boş etiketi yok", o.c_bosKelime === 0, "adet=" + o.c_bosKelime);

    console.log("\n== D) Bitti düğmesi görünür ve tıklaması çalışır ==");
    ok("görev satırında Bitti düğmesi var", o.d_gorevBtnVar === true);
    ok("görev satırındaki düğme birincil sınıfta", /btn-primary/.test(o.d_gorevBtnSinif || ""), o.d_gorevBtnSinif);
    ok("gün detayında Bitti düğmesi var", o.d_detayBtnVar === true);
    ok("ajandada Bitti düğmesi var", o.d_ajandaBtnVar === true);
    ok("gün detayında düğme bulundu ve tıklandı", o.d_detayBtnBulundu === true);
    ok("tıklama tamamlandı kaydı oluşturdu", !!o.d_kayit, "anahtar=" + o.d_gorevAnahtar);
    ok("tıklama sonrası düğme kalktı, tamamlandı notu göründü",
      o.d_sonraBtnVar === false && o.d_sonraNotuVar === true,
      "btnVar=" + o.d_sonraBtnVar + " notVar=" + o.d_sonraNotuVar);

    console.log("\n== SONUÇ: " + gecen + " geçti, " + kalan + " kaldı ==");
    hatalar.forEach(h => console.log("  KALAN: " + h));
    dom.window.close();
    process.exit(kalan ? 1 : 0);
  }
}, 100);
setTimeout(() => { console.log("ZAMAN AŞIMI"); dom.window.close(); process.exit(2); }, 60000);
