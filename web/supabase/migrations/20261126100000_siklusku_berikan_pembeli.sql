-- Siklusku revisi 5 (spec 2026-11-23): tombol admin "Berikan Siklusku ke
-- pembeli aktif".
--
-- Revisi 4 membekukan status Siklusku saat beli, sehingga pembeli LAMA tidak
-- pernah mendapatkannya bila produknya dicentang belakangan. Pemilik memilih
-- mempertahankan pembekuan, tetapi memberi admin satu jalan sadar: RPC di bawah.
--
-- Trigger bekukan_siklusku_akses menolak setiap perubahan langsung pada
-- dengan_siklusku. Satu-satunya pengecualian adalah penanda transaksi
-- `padma.siklusku_manual`, yang hanya dipasang RPC ini (set_config(..., true):
-- berlaku sebatas transaksi). Klien memang tidak punya hak tulis ke tabelnya.
--
-- Didorong ke produksi BERSAMA 20261123100000_siklusku_addon, sebelum kode.

create or replace function public.bekukan_siklusku_akses()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_item boolean;   -- item beku pesanan NEW.pesanan_id untuk produk ini
  v_produk boolean; -- setelan produk saat ini
  v_terbit boolean; -- nilai untuk penerbitan (lahir / terbit ulang)
begin
  -- Revisi 5: pemberian sadar oleh admin lewat berikan_siklusku_pembeli_aktif.
  if tg_op = 'UPDATE' and current_setting('padma.siklusku_manual', true) = 'on' then
    return new;
  end if;

  if new.pesanan_id is not null then
    select bool_or(i.dengan_siklusku_beku) into v_item
      from public.order_items i
     where i.pesanan_id = new.pesanan_id and i.product_id = new.product_id;
  end if;
  select p.sertakan_siklusku into v_produk
    from public.digital_products p where p.id = new.product_id;

  -- Pembelian membawa nilai beku pesanannya; gratis / pemberian admin memakai
  -- setelan produk saat itu (tidak ada pesanan yang membekukannya).
  v_terbit := case when new.sumber = 'beli' and new.pesanan_id is not null
                   then coalesce(v_item, false)
                   else coalesce(v_produk, false) end;

  if tg_op = 'INSERT' then
    new.dengan_siklusku := v_terbit;
  elsif new.diberikan_pada is distinct from old.diberikan_pada then
    -- Terbit ulang (beli lagi / ambil lagi sesudah kedaluwarsa): setelan terbaru.
    new.dengan_siklusku := v_terbit;
  elsif new.pesanan_id is distinct from old.pesanan_id then
    -- Akses AKTIF ditautkan ke pesanan baru (cabang 2a terbitkan_akses_item).
    -- Sumbernya item beku pesanan itu — bukan `sumber`, yang tetap 'gratis' di
    -- cabang ini — dan nilainya tidak pernah turun: yang sudah dibayar tetap.
    new.dengan_siklusku := old.dengan_siklusku or coalesce(v_item, false);
  else
    -- Kedaluwarsa, pencabutan, dan perubahan lain tidak menyentuhnya.
    new.dengan_siklusku := old.dengan_siklusku;
  end if;
  return new;
end;
$$;

revoke all on function public.bekukan_siklusku_akses() from public, anon, authenticated;

create or replace function public.berikan_siklusku_pembeli_aktif(p_product_id uuid)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_sertakan boolean;
  v_jumlah integer;
begin
  -- `user_role()` memulangkan enum app_role: bandingkan sebagai teks, karena
  -- coalesce(enum, '') gagal (22P02) — dan gagal itu bukan 42501.
  if coalesce(public.user_role()::text, '') not in ('admin', 'owner') then
    raise exception 'Hanya admin atau owner.' using errcode = '42501';
  end if;

  select p.sertakan_siklusku into v_sertakan
    from public.digital_products p where p.id = p_product_id;
  if v_sertakan is distinct from true then
    raise exception 'Produk ini tidak menyertakan Siklusku.' using errcode = 'P0001';
  end if;

  perform set_config('padma.siklusku_manual', 'on', true);
  update public.digital_entitlements e
     set dengan_siklusku = true
   where e.product_id = p_product_id
     and e.dicabut_pada is null
     and (e.berlaku_sampai is null or e.berlaku_sampai > now())
     and not e.dengan_siklusku;
  get diagnostics v_jumlah = row_count;
  perform set_config('padma.siklusku_manual', 'off', true);

  return v_jumlah;
end;
$$;

comment on function public.berikan_siklusku_pembeli_aktif(uuid) is
  'Tombol admin (spec 2026-11-23 rev. 5): beri Siklusku kepada pembeli AKTIF produk '
  'bercentang yang belum memilikinya. Akses kedaluwarsa/dicabut tidak disentuh; '
  'pembelian baru tetap dibekukan menurut centang. Memulangkan jumlah baris berubah.';

revoke all on function public.berikan_siklusku_pembeli_aktif(uuid) from public, anon;
grant execute on function public.berikan_siklusku_pembeli_aktif(uuid) to authenticated;
