# Okulizyon yeni sürüm — analiz raporu (ölçüm: 21.12.2026)

> Bu belge yalnız **herkese açık sayfalar ve betikler** üzerinden yapılan
> ölçümlerin sonucudur. Hiçbir öğrenci hesabıyla giriş denenmedi; sahte
> bilgilerle yapılan tek istek, sunucunun güvenlik doğrulamasını ölçmek içindir
> (§5). Ölçüm için açılan geçici kenar fonksiyonu aynı gün silindi (doğrulandı).

## 1. Sonuç (tek cümle)

**Eski öğrenci girişi (ad + okul no + il/ilçe/okul seçimi) kapatıldı; yerine
e-posta + parola ve telefon doğrulamalı üyelik sistemi geldi ve girişler
Cloudflare Turnstile ile sunucu tarafında korunuyor — uygulamamızın sunucu
tarafından otomatik çekimi bu haliyle çalışamaz.**

## 2. Zaman çizelgesi (canlı kanıt)

| Tarih | Olay | Kanıt |
|---|---|---|
| 01.12.2026 04:30 UTC | Son başarılı çekim (`durum=ok`, 1 sınav) | `okulizyon_kuyrugu` |
| 07.12.2026 Pazartesi 10:00 | Eski girişin kapanış mesajında yazan "tahmini bitiş" | Aşağıdaki mesaj |
| 21.12.2026 04:30 UTC | Günlük cron çekimi: kimlikli 3 hesabın **üçü de** `red` | `okulizyon_kuyrugu` (3/3 aynı saniyeler) |

Kapanış mesajı (eski `/ajax/ogrencigirisarama.php` artık bu metinle dönüyor):

> "Güncelleme nedeniyle öğrenci giriş sayfalarımız geçici olarak kapalıdır.
> Tahmini bitiş: 07.12.2026 Pazartesi 10:00 Anlayışınız için teşekkür ederiz."

Bugün 21.12.2026; mesaj ve yeni sistem hâlâ aynı. Yani bu bir bakım penceresi
değil, **kalıcı geçiş**: eski sayfa `/app2/ogrgiris/` artık yeni ana sayfaya
(`/app2/index.php`) düşüyor.

> Kullanıcı notu (21.12.2026): Güncellemenin **16 Aralık'ta** biteceği
> söylenmiş; kullanıcı henüz kendi hesabıyla bile giriş yapamıyor. Bu yüzden
> uygulama tarafında değişiklik yapılmayacak; kullanıcının giriş yapabildiği
> gün §8'deki bilinmeyenler ölçülecek (şifre paylaşımı olmadan).

## 3. Eski vs yeni

| Alan | Eski (28.10.2026'da ölçülmüydü) | Yeni (21.12.2026 ölçümü) |
|---|---|---|
| Öğrenci girişi adresi | `/app2/ogrgiris/` | `/app2/giris/?gt=ogrenci` |
| Kimlik modeli | Ad soyad + okul no + sınıf + il/ilçe/okul listeden seçim; parolası yalnız bazı okullarda | **E-posta + parola** (tüm giriş türlerinde aynı form) |
| Kayıt | Okul kaydı üzerinden (hesap okulda açılır) | Kendin kayıt: **telefon SMS kodu → bilgiler → parola**; "Kaydınızı yenilemeniz gerekiyor. Kaydı tamamladığınızda eski hesabınız, yeni hesabınızla ilişkilendirilecek." |
| Bot koruması | Yoktu | **Cloudflare Turnstile** (giriş, kayıt, parola sıfırlama — hepsinde) |
| Giriş sonrası | `/app2/ogrenci/?pg=…` | Önce rol seçimi: `?pg=roller` |
| Ana sayfa | — | Yeni: öğrenci/veli/okul-öğretmen/bayi ayrı girişleri, iki ayrı KVKK metni |
| Betik sürümü | `orbimogrgiris.js?v=257` | `v=316` (tüm yeni betikler + logo) |
| Veri kapsamı (KVKK) | Sınav sonuçları | + telefon, e-posta doğrulama, okul kaydıyla eşleştirme, IP/cihaz/CAPTCHA kayıtları, sıralamalar; okul "Üst Paket"inde devamsızlık, ödev, etüt, finans modülleri |

Giriş türleri (`?gt=ogrenci|veli|ogretmen|bayi`) aynı e-posta formuna çıkıyor;
fark yalnız giriş sonrası rolde.

## 4. Yeni akışlar (sayfaların kendi betiklerinden ölçüldü)

### 4.1 Giriş — `orbimgiris.js?v=316`

- Form `#giris_form`: `email`, `parola` (girişte 5–25 karakter doğrulanıyor) +
  formda `data-turnstile-key` (24 karakterlik sitekey sayfada açık duruyor).
- Gönderim: `POST multipart/form-data` → `ajax/core/login.php`
  (yani `/app2/giris/ajax/core/login.php`).
- **200** → `?pg=roller` sayfasına ("Sistem açılıyor...").
- **HTTP 300 + `eskiVeri`** → `?pg=kayit&eskiveri=…` (hesabı yenilenmemiş
  kullanıcı kayıt yenilemeye gönderiliyor).
- Hata gövdesi: `{errors: ["…"]}` biçiminde liste.
- Turnstile: `render=explicit`, boyut `flexible`, eylem adı `giris`. Token
  gelmeden giriş düğmesi açılmıyor; her hata sonunda `turnstileReset()` tokeni
  yeniliyor. Normal akışta token `cf-turnstile-response` alanı olarak forma
  kendiliğinden ekleniyor.

### 4.2 Kayıt — `orbimkayit.js?v=316` (üç adım, tek uç: `ajax/core/kayit.php`)

1. `git=gonder`: telefon (maske `0.5xx xxx xx xx`) → SMS kodu gönderilir.
   Yanıt: `dogrulamaId1`, `dogrulamaId2`, `gecerlilikZamani` (sayfa ~180 sn
   sayaç gösteriyor). 6 haneli kodda ilk hane 0 olamıyor (maske/doğrulama öyle).
2. `git=dogrula`: telefon + kod + iki dogrulama kimliği → yanıt `refId1/refId2`,
   üçüncü adımın alanları açılır.
3. `git=kaydet`: ad, soyadı, e-posta, parola (tekrar) + `refid1/refid2` +
   `eskiveri` (varsa) → kayıt tamam; mobil uygulama bağlamında
   `okulizyon://kayit?durum=tamam` derin bağlantısına dönülüyor.
   Parola kuralı: 8–25 karakter ve güç ölçümü (zxcvbn) 2'nin altına düşemez.
   Ad/soyadı yalnız harf ve boşluk, her kelime ≥ 2 harf.

Her adımda Turnstile yeniden doğrulanıyor (aynı ortak betik:
`orbimgirisgenel.js`).

### 4.3 Parola sıfırlama — `orbimparolamiunuttum.js?v=316`

`POST ajax/core/parolamiunuttum.php` (yalnız `email`) → "Mail gönderildi...".

### 4.4 Roller ve panel (kısmen bilinmiyor)

`?pg=roller` oturum istiyor; kimliksiz istekler `/app2/giris/`e geri atılıyor.
Eski öğrenci paneli `/app2/ogrenci/?pg=sinavsonuclari` da kimliksiz aynı yere
düşüyor. Rol seçiminin ucu, panel adresi ve sonuç sayfasının yeni yapısı
yalnız **gerçek bir hesapla giriş yapıldığında** görülebilir (§7).

### 4.5 Betik envanteri (yeni giriş sayfaları)

| Dosya | Görevi |
|---|---|
| `../orbimassets/js/orbimgenel.js?v=316` | Ortak arayüz yardımcıları (`Orbim`) |
| `orbimgirisgenel.js?v=316` | Turnstile kurulum/sıfırlama (`OrbimGirisGenel`) |
| `orbimgiris.js?v=316` | Giriş gönderimi |
| `orbimkayit.js?v=316` | Üç adımlı kayıt |
| `orbimparolamiunuttum.js?v=316` | Parola sıfırlama |
| `challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` | Cloudflare Turnstile |
| `zxcvbn.js` (kayıt sayfasında) | Parola güç ölçümü |

## 5. Sunucu ölçümü: token'sız giriş reddediliyor

Sahte e-posta/parola ile, Turnstile token'ı **olmadan** sunucudan
(geçici ölçüm fonksiyonu üzerinden) `login.php`ye istek atıldı:

```
HTTP 400  {"errors":["Güvenlik doğrulaması zorunludur."]}
Set-Cookie: yok
```

Yani doğrulama yalnız sayfa tarafında değil, **sunucuda zorunlu**. Token'ı
olmayan hiçbir otomatik istek (bizim kenar fonksiyonumuz dahil) giriş yapamaz.
Bu, tasarımın bilinçli parçası: yeni KVKK metni de "bot doğrulama … CAPTCHA
kayıtları"nı açıkça sayıyor.

## 6. Hâlâ çalışan eski uçlar

İlçe ve kurum listeleri **yaşıyor** (bugün canlı JSON döndü):

- `/ajax/ilceler.php?ilkodu=27` → 10 ilçe, kodlar aynı (Şahinbey 1841…)
- `/ajax/kurumlar.php?ilcekodu=1841` → kurum listesi, AKKENT ANADOLU LİSESİ 751187 dahil

`okulizyon-liste` fonksiyonunun il listesi de kırılmaz: eski seçim sayfası
kapanınca boş dönen liste, fonksiyonun 81 il sabit listesine düşüyor.

## 7. Uygulamamıza etkisi

| Parça | Durum |
|---|---|
| `supabase/functions/okulizyon-cek/index.ts` (giriş akışı: `/app2/ogrgiris/`, `ogrencigirisarama.php`, `ogrencigiris.php`) | **Çalışmıyor** — kapanış mesajı `red` olarak yazılıyor; cron her sabah aynı `red` durumunu güncelliyor |
| Aynı fonksiyon: sonuç kartları + detay ayrıştırıcısı (`?pg=sinavsonuclari`, `?pg=yks&sid=`) | Bilinmiyor — yeni panelin yapısı hesapla görülmeden söylenemez |
| `okulizyon_kimlik` bağı (kurumkodu + okul no = tek hesap) | Yeni modelde karşılığı yok; bağ artık Okulizyon'un kendi `eskiveri` eşleştirmesiyle kuruluyor |
| Profil/kurulum kimlik formu (ad, okul no, il/ilçe/okul) | Eski modele göre; kayıt yenileme adımlarını anlatmıyor |
| `okulizyon-liste` (ilçe/okul) | Çalışıyor (§6) |

Kullanıcıya bugün görünen: çekimde "Güncelleme nedeniyle öğrenci giriş
sayfalarımız geçici olarak kapalıdır…" mesajı. Mesaj doğru ama **sonrası yok**:
ne yapılması gerektiği (kayıt yenileme) yazmıyor.

## 8. Bilinmeyenler (gerçek hesap ister)

1. `?pg=roller` sonrası panel adresi ve öğrenci panelinin yapısı.
2. Sonuç listesi/detay sayfalarının yeni biçimi (kartlar, `sid`, video düğmeleri aynı mı?).
3. Başarılı girişte oturum çerezinin adı/biçimi.
4. `eskiveri` değerinin neyi temsil ettiği (eşleştirmenin anahtarı telefona mı dayanıyor?).
5. Mobil uygulama (`com.orbim.okulizyon`) girişi aynı uçları mı kullanıyor?
   (Kayıt betiğindeki `kaynak=uygulama` derin bağlantısı, uygulamanın kayıt
   için bu web sayfalarını kullandığını gösteriyor.)
   Play kaydında uygulamanın son güncellemesi 06.07.2026 görünüyor — web
   geçişinden (Aralık) eski; uygulamanın da yenilenmesi beklenir.

Bunların hiçbiri için kullanıcının şifresini bizimle paylaşması gerekmiyor:
kullanıcı **kendi tarayıcısında** yeni kaydını tamamlayıp giriş yapar; panel
adresleri ve sonuç sayfası yapısı (kişisel veri içermeyen iskelet) oradan
ölçülebilir.

## 9. Seçenekler ve önerilen sıra

**A. Kısa vade — yönlendirme (kod değişikliği küçük):**
Çekimdeki kapanış mesajı özel bir duruma çevrilir ("Okulizyon girişi
yenilendi — önce kaydınızı yenileyin") ve profil ekranında kayıt yenileme
adımları + bağlantısı gösterilir. Şifre istenmez.

**B. Hesaplı keşif (kullanıcının cihazında):**
Yeni kaydı tamamlanan hesapla giriş yapılır; §8'deki bilinmeyenler ölçülür.
Şifre hiçbir yere yazılmaz, bizimle paylaşılmaz.

**C. Çekim biçimi — ancak B'den sonra tasarlanır.** Turnstile, otomasyonu
bilinçli engelliyor; token üretimini aşmaya yönelik otomasyon (sayfa
görevlisiyle doğrulama geçme vb.) bu tasarımın parçası olmayacak. Gerçekçi
yollar, ölçümlere göre şunlardan biri olacak:
   - kullanıcının kendi tarayıcısında giriş yapıp sonuç sayfasını uygulamaya
     taşıdığı **kullanıcı destekli aktarım**, ya da
   - OrbimSoft'tan izin/düzenli erişim yolu istenmesi
     (bkz. `docs/GUVENLIK-VE-KVKK.md` §6c'deki mevcut hukuki değerlendirme).

**D. Kimlik modeli kararı:** Yeni modelde "okul no bağı" yerine bağ
Okulizyon hesabı üzerinden olur; ama çekim yolu netleşmeden bağ tablosu
değiştirilmez.

## 10. Güvenlik / KVKK notları

- Parolanın hiçbir koşulda saklanmaması ilkesi (v103/v107) yeni modelde de
  aynen geçerli; istenirse yalnız çekim isteği süresince bellekte olur.
- Yeni sistem telefon numarasını güncel kimlik verisi sayıyor. Bizim
  uygulamamıza telefon alanı açmak, veri minimizasyonuna aykırı olur —
  kayıt yenileme kullanıcının Okulizyon'un kendi sayfasında kalır.
- `eskiveri` adres çubuğunda taşınıyor; bağlantı paylaşılırsa eski hesapla
  eşleştirme riski taşır. Kullanıcıya "bağlantıyı kimseyle paylaşma" kuralı
  rapora not edilmeli.

---
Ölçüm kaynakları: okulizyon.com ana sayfa, `/app2/giris/?gt=*`, `?pg=kayit`,
`?pg=parolamiunuttum`, `orbimgiris.js`, `orbimgirisgenel.js`, `orbimkayit.js`,
`orbimparolamiunuttum.js`, `orbimgenel.js` (tümü `?v=316`),
`/app2/kvkk.php?metin=ogrenci-veli`, eski `/ajax/ilceler.php` +
`/ajax/kurumlar.php` (canlı), `public.okulizyon_kuyrugu` durumu,
token'sız sahte giriş denemesi (sonuç §5).
