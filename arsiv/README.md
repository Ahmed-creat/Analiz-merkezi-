# Arşiv

Burada duran dosyalar **silinmedi**. Uygulamanın çalışması için gerekmiyorlar;
sadece depo kökünü sadeleştirmek için buraya taşındılar. Geçmişleri git'te
duruyor, istendiği an geri alınabilir.

## Klasörler

| Klasör | Ne var | Neden burada |
|---|---|---|
| `soru_havuzlari/eski-pwa` | 153 soru havuzu JSON | Eski PWA sürümünün havuzları. Yayınlanan havuzlar `site/content/soru_havuzlari/` altında. |
| `soru_havuzlari/eski-site` | 153 soru havuzu JSON | Eski site sürümünün havuzları. |
| `okulizyon-metin-esleme.json` | Metin eşleme tablosu | Eski eşleme; güncel eşleme `site/` içinde. |
| `site-eski-pwa/` | `app-pwa.js` (v30.1), `sw.js` (236 satır) | Depo kökündeki **eski** PWA kopyaları. Yayınlanan sürüm `site/app-pwa.js` (v128+) ve `site/sw.js` (471 satır, tüm modüller ASSETS'te). Kök kopyalar bayattı: `kasa.js`, `koc.js`, `mesaj.js` yoktu. |
| `kok-dosyalar-2026-10-27/` | Eski zip paketleri + dönem raporları (`FIX_RAPORU.md`, `DEGISIKLIKLER-v35.x.md`, …) | 27 Ekim 2026 temizliği. |
| `main-eski-dosyalar-2026-10-27/` | `okul-sitesi.js`, `degisiklik-kontrol.js`, `tests/okulizyon-okul-smoke.js`, `pwa-files/` (15 dosya) | `main` dalında vardı, çalışma dalında yoktu. Hiçbir kod bunları `require` etmiyordu — arşivlendi. |

## Geri alma

```bash
# Tek dosya
git mv arsiv/site-eski-pwa/sw.js sw.js

# Ya da git geçmişinden
git log --oneline --all -- app-pwa.js
git checkout <commit> -- app-pwa.js
```

## Kural

Yeni sürümler **her zaman** `site/` klasörüne yazılır. Kök dizine PWA kopyası
konmaz — iki kopya zamanla ayrışıyor (v30.1 vs v128 gibi).
