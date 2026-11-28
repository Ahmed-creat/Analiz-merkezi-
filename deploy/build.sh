#!/usr/bin/env bash
# Vercel build adımı: yayınlanacak statik PWA'yı bu depodaki site/ klasöründen üretir.
# Vercel projesi GitHub hesabına bağlanmadığı için (Login Connection yok) dosyalar
# build sırasında public depodan klonlanır; çıktı out/ klasörüne kopyalanır.
#
# v129 — KALICI ÇÖZÜM: kaynak dal ARTIK main. Böylece:
#   • main'e merge/push → Vercel production'a otomatik çıkar (elle promote YOK)
#   • çalışma dalları (arena/*) yalnız önizleme üretir, canlıyı etkilemez
# SITE_BRANCH ortam değişkeni verilirse o dal kullanılır (geri dönüş yolu).
set -euo pipefail

BRANCH="${SITE_BRANCH:-main}"
REPO="${SITE_REPO:-https://github.com/Ahmed-creat/Analiz-merkezi-.git}"
KAYNAK="/tmp/analiz-merkezi-kaynak"

rm -rf "$KAYNAK" out
mkdir -p out

# Bayat önizleme/kurulum dosyaları yayına sızmasın (depoda izlenen eski kopyalar).
git clone --depth 1 --branch "$BRANCH" "$REPO" "$KAYNAK"
cp -a "$KAYNAK/site/." out/
rm -rf out/node_modules 2>/dev/null || true

test -f out/index.html
test -f out/app-pwa.js
test -d out/content/soru_havuzlari
test -f out/okz-konu.js
test -f out/content/konu_esleme.json

# Sürüm damgası görünür olsun (hangi sürüm canlıda olduğu build logundan okunur).
SURUM=$(grep -m1 'const PWA_SURUM' out/app-pwa.js | sed 's/.*"\(.*\)".*/\1/')
echo "Yayın sürümü: ${SURUM:-BILINMIYOR} (dal: $BRANCH)"
echo "Yayın paketi hazır: $(find out -type f | wc -l) dosya, $(du -sh out | cut -f1)"

# Supabase erişim kontrolü (build ortamından, kritik değil)
if [ -n "${SUPABASE_URL:-}" ] && [ -n "${SUPABASE_ANON_KEY:-}" ]; then
  KOD=$(curl -s -o /dev/null -m 10 -w '%{http_code}' \
    -H "apikey: ${SUPABASE_ANON_KEY}" \
    -H "Authorization: Bearer ${SUPABASE_ANON_KEY}" \
    "${SUPABASE_URL}/rest/v1/app_states?select=user_id&limit=1" || true)
  echo "Supabase REST kontrolü: HTTP ${KOD} (anon anahtar geçerli, RLS: boş liste beklenir)"
else
  echo "Supabase ortam değişkenleri tanımlı değil (statik site için sorun değil)."
fi
