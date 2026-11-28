#!/usr/bin/env bash
# Vercel build adımı: yayınlanacak statik PWA'yı bu depodaki site/ klasöründen üretir.
#
# ÖNEMLİ (v129 — ölçülmüş düzen):
#   Vercel projesinde Root Directory = deploy/, Production Branch = main.
#   Bu yüzden Git sekmesinde "branch" seçimi görünmez; proje depoya bağlıdır
#   ve main'e gelen her push production'a çıkar, elle promote GEREKMEZ.
#   (Kanıt: 3a4c223 merge → promote yapılmadan canlı v129 oldu.)
#
# KAYNAK DALI OTOMATİK SEÇİLİR — sabit dal adı yok:
#   1) SITE_BRANCH verilmişse o
#   2) Vercel bu build için hangi commit'i gönderdiyse ONUN kendi dalı
#   3) hiçbiri yoksa main
# Böylece çalışma dalları KENDİ kodunu paketler; main ise main'i.
# (Sabit dal adı v129'da bir kez build'i kırdı: arena push'u main'den site/
#  bekledi, main'de o an henüz site/ yoktu → yarış koşulu.)
set -euo pipefail

REPO="${SITE_REPO:-https://github.com/Ahmed-creat/Analiz-merkezi-.git}"
KAYNAK="/tmp/analiz-merkezi-kaynak"

rm -rf "$KAYNAK" out
mkdir -p out

# ---- 1) Hangi dal? ---------------------------------------------------------
# Öncelik:
#   a) SITE_BRANCH (elle geri dönüş yolu)
#   b) VERCEL_GIT_COMMIT_REF — Vercel bu build için hangi dalı gönderdiyse ONU verir
#      (ağ/API gerekmez; çalışma dalları kendi kodunu, main main'i paketler)
#   c) main
if [ -n "${SITE_BRANCH:-}" ]; then
  BRANCH="$SITE_BRANCH"
  echo "Kaynak dal: SITE_BRANCH=$BRANCH"
elif [ -n "${VERCEL_GIT_COMMIT_REF:-}" ]; then
  BRANCH="$VERCEL_GIT_COMMIT_REF"
  echo "Kaynak dal: bu build'in kendi dalı → $BRANCH"
  # CANLI KORUMASI: production build'i yalnız main'den beslenir. Bir çalışma
  # dalı (arena/*) yanlışlıkla production'a bağlanırsa canlıya SIZMASIN.
  if [ "${VERCEL_ENV:-}" = "production" ] && [ "$BRANCH" != "main" ]; then
    echo "UYARI: production build'i '$BRANCH' dalından geldi — canlı kaynak main'e sabitlendi." >&2
    BRANCH="main"
  fi
else
  BRANCH="main"
  echo "Kaynak dal: main (varsayılan)"
fi

# ---- 2) Klonla -------------------------------------------------------------
git clone --depth 1 --branch "$BRANCH" "$REPO" "$KAYNAK"

# ---- 3) site/ yoksa açık mesajla dur (sessiz kırılma olmasın) --------------
if [ ! -d "$KAYNAK/site" ]; then
  echo "HATA: '$BRANCH' dalında site/ yok — yayın paketi üretilemez." >&2
  echo "Çözüm: ya bu dalı main ile hizala ya da SITE_BRANCH=main ver." >&2
  exit 1
fi

cp -a "$KAYNAK/site/." out/
rm -rf out/node_modules 2>/dev/null || true

# ---- 4) Çıktı kontrolü -----------------------------------------------------
test -f out/index.html
test -f out/app-pwa.js
test -d out/content/soru_havuzlari
test -f out/okz-konu.js
test -f out/content/konu_esleme.json

# Sürüm damgası görünür olsun (hangi sürüm canlıda olduğu build logundan okunur).
SURUM=$(grep -m1 'const PWA_SURUM' out/app-pwa.js | sed 's/.*"\(.*\)".*/\1/')
echo "Yayın sürümü: ${SURUM:-BILINMIYOR} (dal: $BRANCH)"
echo "Yayın paketi hazır: $(find out -type f | wc -l) dosya, $(du -sh out | cut -f1)"

# ---- 5) Supabase erişim kontrolü (kritik değil) ----------------------------
if [ -n "${SUPABASE_URL:-}" ] && [ -n "${SUPABASE_ANON_KEY:-}" ]; then
  KOD=$(curl -s -o /dev/null -m 10 -w '%{http_code}' \
    -H "apikey: ${SUPABASE_ANON_KEY}" \
    -H "Authorization: Bearer ${SUPABASE_ANON_KEY}" \
    "${SUPABASE_URL}/rest/v1/app_states?select=user_id&limit=1" || true)
  echo "Supabase REST kontrolü: HTTP ${KOD} (anon anahtar geçerli, RLS: boş liste beklenir)"
else
  echo "Supabase ortam değişkenleri tanımlı değil (statik site için sorun değil)."
fi
