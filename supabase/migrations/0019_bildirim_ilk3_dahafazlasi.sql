-- ============================================================
-- v127 — BİLDİRİM: SAYAÇ DEĞİL, GÖREV ADLARI (ilk 3 + daha fazlası)
-- ------------------------------------------------------------
-- KULLANICI (28 Kas):
--   "hani görevler sabit ya diyorum ki o gün ne görev varsa görevler
--    bölümünde o olsun. 17 satırlık bildirim mi olur? Saçmalama
--    bildirimlerde ilk 3 görev ve 'daha fazlası' olsun."
--
-- ESKİ GÖVDE: "Bugün: 3 görev · 6 tekrar · 8 acil konu. En önce: ..."
--   → kullanıcı kaç iş olduğunu değil, HANGİ iş olduğunu görmek istiyor.
-- YENİ GÖVDE: "Bugün: 1) Konu çalış · 2) Soru çözümü · 3) Kitap oku ·
--   daha fazlası: 14 iş."  (listede 3'ten az varsa yalnız olanlar yazılır)
--
-- GÖREV ADLARI uygulamadaki gunlukGorevler() sırasıyla aynıdır:
--   tekrar → 5 soruluk testler → sınav hazırlığı → nedensiz hata →
--   tekrar kartları → çekirdek üç görev (oku · soru · çalış).
-- Burada yalnız uygulamanın da ürettiği adlar yazılır; uydurma satır yok.
--
-- UYGULAMA TARAFI: site/index.html → bildirimGarantisi() aynı kuralı
-- uygular; iki kanal aynı metni gösterir.
-- ============================================================

create or replace function public.bildirim_garantisi()
returns jsonb
language plpgsql
security definer
as $function$
declare
  r record; a record;
  v_state jsonb; dt jsonb;
  bugun date := (now() at time zone 'Europe/Istanbul')::date;
  saat int := extract(hour from (now() at time zone 'Europe/Istanbul'));
  vardiya text := case when extract(hour from (now() at time zone 'Europe/Istanbul')) < 14 then 's' else 'a' end;
  sirket text := (select decrypted_secret from vault.decrypted_secrets where name = 'bildirim_secret');
  gorev_sayi int := 0; tekrar_sayi int := 0; acil_sayi int := 0; nedensiz_sayi int := 0;
  tekrar_liste text := ''; acil_liste text := '';
  isler text[] := array[]::text[];      -- v127: görev ADLARI (sırayla)
  parcalar text; baslik text; govde text; yuk text;
  imza text; deneme int; yeni int; gonderilen int := 0; atlanan int := 0;
  ad text;                             -- v127: tek tek görev adı
  i int := 0;
begin
  -- Sessiz saat: TR 06:00–20:59 dışında gönderim yok.
  if saat < 6 or saat >= 21 then
    return jsonb_build_object('atlandi', 'sessiz saat', 'saat', saat);
  end if;

  for r in select distinct user_id from public.push_abonelikleri where aktif is true loop
    v_state := null;
    select s.state into v_state from public.app_states s where s.user_id = r.user_id limit 1;
    if v_state is null then atlanan := atlanan + 1; continue; end if;

    gorev_sayi := 0; tekrar_sayi := 0; acil_sayi := 0; nedensiz_sayi := 0;
    tekrar_liste := ''; acil_liste := ''; isler := array[]::text[];

    -- ---------------------------------------------------------
    -- 1) TEKRAR — hafıza planında günü gelmiş konular
    --    (uygulamada bu TEK bir satırdır: "N konu tekrar bekliyor")
    -- ---------------------------------------------------------
    select coalesce(count(*), 0), coalesce(string_agg(konu, ', ' order by konu), '')
      into tekrar_sayi, tekrar_liste
    from (
      select distinct coalesce(nullif(split_part(m.key, ' > ', 2), ''), m.key) as konu
      from jsonb_each(coalesce(v_state->'memory', '{}'::jsonb)) m
      where exists (
        select 1 from jsonb_each_text(coalesce(m.value->'schedule', '{}'::jsonb)) sch
        where sch.value ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
          and left(sch.value, 10)::date <= bugun
      )
      and coalesce(m.value->>'completedAt', '') <> ''
    ) t;

    if tekrar_sayi > 0 then
      isler := isler || (tekrar_sayi || ' konu tekrar bekliyor');
    end if;

    -- ---------------------------------------------------------
    -- 2) GÖREV — bugün yapılmayan çekirdek görevler (oku · soru · çalış)
    -- ---------------------------------------------------------
    dt := coalesce(v_state->'dailyTasks', '{}'::jsonb);
    if coalesce(dt->>'date', '') <> bugun::text then
      -- Gün dönmüş: uygulama açılışta üç görevi sıfırlar.
      isler := isler || 'Kitap oku' || 'Soru çözümü' || 'Konu çalış';
      gorev_sayi := 3;
    else
      if lower(coalesce(dt->>'read', '')) not in ('true', 't', '1') then
        isler := isler || 'Kitap oku'; gorev_sayi := gorev_sayi + 1;
      end if;
      if lower(coalesce(dt->>'solve', '')) not in ('true', 't', '1') then
        isler := isler || 'Soru çözümü'; gorev_sayi := gorev_sayi + 1;
      end if;
      -- "Konu çalış": bayrak YA DA bugün yapılmış bir çalışma kaydı
      if lower(coalesce(dt->>'study', '')) not in ('true', 't', '1')
         and not exists (
           select 1 from jsonb_each(coalesce(v_state->'bkt_state', '{}'::jsonb)) b
           where left(coalesce(b.value->>'study_completed_at', ''), 10) = bugun::text
         )
      then
        isler := isler || 'Konu çalış'; gorev_sayi := gorev_sayi + 1;
      end if;
    end if;

    -- Nedeni işlenmemiş hata satırları uygulamada AYRI bir görevdir.
    select count(*) into nedensiz_sayi from (
      select e.value as e
      from jsonb_array_elements(coalesce(v_state->'exams', '[]'::jsonb)) kayit,
           lateral jsonb_array_elements(coalesce(kayit->'errorLogs', '[]'::jsonb)) e
      union all
      select e.value as e
      from jsonb_array_elements(coalesce(v_state->'questions', '[]'::jsonb)) kayit,
           lateral jsonb_array_elements(coalesce(kayit->'errorLogs', '[]'::jsonb)) e
    ) q
    where coalesce(q.e->>'type', '') = '';
    if nedensiz_sayi > 0 then
      isler := isler || (nedensiz_sayi || ' hatanın nedeni eksik');
      gorev_sayi := gorev_sayi + 1;
    end if;

    -- ---------------------------------------------------------
    -- 3) ACİL KONU — nedeni SEÇİLMİŞ hata kayıtları (uygulama puanlaması)
    --    Nedeni boş satır puan 0 alır → acil sayılmaz.
    -- ---------------------------------------------------------
    with hatalar as (
      select 'deneme'::text as kaynak, e.value as e
      from jsonb_array_elements(coalesce(v_state->'exams', '[]'::jsonb)) kayit,
           lateral jsonb_array_elements(coalesce(kayit->'errorLogs', '[]'::jsonb)) e
      union all
      select 'test'::text as kaynak, e.value as e
      from jsonb_array_elements(coalesce(v_state->'questions', '[]'::jsonb)) kayit,
           lateral jsonb_array_elements(coalesce(kayit->'errorLogs', '[]'::jsonb)) e
    ), puanli as (
      select coalesce(nullif(split_part((e->>'lesson') || ' > ' || (e->>'topic'), ' > ', 2), ''), (e->>'topic')) as konu,
             case
               when (e->>'type') in ('Konuyu Bilmiyordum', 'KONUEKSİKLİĞİ', 'KONU EKSİKLİĞİ')
                 then case when kaynak = 'deneme' then 1.5 else 1.0 end
               when (e->>'type') = 'ÇÖZÜMYOLUNUBULAMADIM' then 0.8
               when (e->>'type') in ('ANLAMADIM', 'İşlem Hatası/Dikkatsizlik') then 0.5
               when (e->>'type') = 'Kodlama/Kitapçık Hatası' then 0.1
               else 0
             end as puan
      from hatalar
      where (e->>'topic') is not null and (e->>'lesson') is not null
        and (e->>'date') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
        and not exists (
          select 1 from jsonb_each(coalesce(v_state->'memory', '{}'::jsonb)) m
          where m.key = (e->>'lesson') || ' > ' || (e->>'topic')
            and (m.value->>'completedAt') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
            and left(m.value->>'completedAt', 10)::date > left(e->>'date', 10)::date
        )
    ), toplam as (
      select konu, sum(puan) as puan from puanli where puan > 0 group by konu
    ), sirali as (
      select konu, puan, row_number() over (order by puan desc, konu) as sira from toplam
    )
    select coalesce(count(*), 0),
           coalesce((select string_agg(
               case when length(konu) > 45 then left(konu, 45) || '…' else konu end,
               ', ' order by puan desc, konu)
             from sirali where sira <= 3), '')
      into acil_sayi, acil_liste
    from sirali;

    if acil_sayi > 0 then
      isler := isler || (acil_sayi || ' acil konu');
    end if;

    -- Hiçbir iş yoksa sessiz: uydurma bildirim gönderilmez.
    if array_length(isler, 1) is null then
      atlanan := atlanan + 1; continue;
    end if;

    -- İçerik imzası: aynı içerik aynı gün ikinci kez gönderilmez.
    imza := md5(array_to_string(isler, '|'));
    if exists (
      select 1 from public.bildirim_log
      where user_id = r.user_id and anahtar = bugun::text || ':' || vardiya || ':sig:' || imza
    ) then
      atlanan := atlanan + 1; continue;
    end if;

    -- Günlük tavan (spam yok)
    select count(*) into deneme from public.bildirim_log
    where user_id = r.user_id and anahtar like bugun::text || ':%:try:%';
    if deneme >= 6 then atlanan := atlanan + 1; continue; end if;

    insert into public.bildirim_log (user_id, anahtar, gun)
    values (r.user_id, bugun::text || ':' || vardiya || ':try:' || (deneme + 1), bugun)
    on conflict do nothing;
    get diagnostics yeni = row_count;
    if yeni = 0 then atlanan := atlanan + 1; continue; end if;

    insert into public.bildirim_log (user_id, anahtar, gun)
    values (r.user_id, bugun::text || ':' || vardiya || ':sig:' || imza, bugun)
    on conflict do nothing;

    -- ---------------------------------------------------------
    -- MESAJ — İLK 3 İŞ + "daha fazlası" (sayaç cümlesi YOK)
    -- ---------------------------------------------------------
    parcalar := '';
    i := 0;
    foreach ad in array isler loop
      i := i + 1;
      if i > 3 then exit; end if;
      parcalar := parcalar || case when parcalar <> '' then ' · ' else '' end
        || i || ') ' || ad;
    end loop;

    baslik := case when vardiya = 's' then 'Bugün seni bekleyenler' else 'Akşam: bugün seni bekleyenler' end;
    govde := 'Bugün: ' || parcalar || '.';
    if array_length(isler, 1) > 3 then
      govde := govde || ' daha fazlası: ' || (array_length(isler, 1) - 3) || ' iş.';
    end if;
    govde := govde || ' Görevler → Bugün Ne Yapmalıyım?';

    yuk := jsonb_build_object('title', baslik, 'body', govde, 'url', './', 'kind', 'gunluk')::text;

    for a in select id from public.push_abonelikleri where aktif is true and user_id = r.user_id loop
      perform net.http_post(
        url := 'https://ztgzmhfklsdlngrtennp.supabase.co/functions/v1/push-tani',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-bildirim-secret', sirket),
        body := jsonb_build_object(
          'abonelik_id', a.id, 'ttl', '5400', 'urgency', 'high',
          'topic', 'am-' || to_char(bugun, 'YYYYMMDD') || '-' || vardiya,
          'sifreli', 'webpush', 'mesaj', yuk
        )
      );
      gonderilen := gonderilen + 1;
    end loop;
  end loop;

  return jsonb_build_object(
    'gonderilen', gonderilen, 'atlanan', atlanan,
    'surum', 'v127 — bildirim ilk 3 iş + daha fazlası; görev adları listeden.'
  );
end;
$function$;
