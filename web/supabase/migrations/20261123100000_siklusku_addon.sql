-- Addon Siklusku per produk (spec 2026-11-23, revisi 4).
--
-- Admin/owner mencentang "Sertakan Siklusku" pada produk mana pun. Pembeli
-- mendapat Siklusku dari AKSES-nya, dan statusnya DIBEKUKAN saat beli — seperti
-- harga dan masa berlaku: mencabut centang tidak mencabut apa yang sudah
-- dibayar, mencentang belakangan tidak memberi kepada pembeli lama.
--
-- Pembekuan dikerjakan dua trigger, BUKAN dengan mendefinisikan ulang
-- buat_pesanan_keranjang / terbitkan_akses_item / ambil_produk_gratis: fungsi
-- itu sudah berjalan di produksi bersama uang sungguhan, dan salinan ulang
-- badan plpgsql-nya yang panjang adalah tempat cacat lahir diam-diam.
--
-- Hanya menambah: tidak ada kolom atau fungsi lama yang dibuang.

alter table public.digital_products
  add column sertakan_siklusku boolean not null default false;

comment on column public.digital_products.sertakan_siklusku is
  'Setelan SAAT INI: pembelian berikutnya menyertakan akses Siklusku. Mengubahnya '
  'tidak mengubah akses yang sudah terbit (lihat digital_entitlements.dengan_siklusku).';

alter table public.order_items
  add column dengan_siklusku_beku boolean not null default false;

comment on column public.order_items.dengan_siklusku_beku is
  'sertakan_siklusku produk SAAT item lahir (checkout). Diisi trigger '
  'bekukan_siklusku_item, tidak pernah dari pemanggil, dan tidak berubah sesudahnya.';

alter table public.digital_entitlements
  add column dengan_siklusku boolean not null default false;

comment on column public.digital_entitlements.dengan_siklusku is
  'Akses ini menyertakan Siklusku. Dibekukan trigger bekukan_siklusku_akses: dari '
  'item pesanan untuk pembelian, dari produk untuk pengambilan gratis. Gerbang '
  '/siklusku membaca kolom ini lewat punya_siklusku(), bukan setelan produk.';

-- ---------------------------------------------------------------------------
-- order_items: beku saat lahir, tetap sesudahnya.
-- ---------------------------------------------------------------------------
create or replace function public.bekukan_siklusku_item()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    -- Beku berarti beku: tidak ada jalur yang boleh mengubahnya sesudah checkout.
    new.dengan_siklusku_beku := old.dengan_siklusku_beku;
    return new;
  end if;

  -- Selalu diturunkan dari produk; nilai yang dikirim pemanggil diabaikan.
  new.dengan_siklusku_beku := new.jenis = 'produk_digital'
    and new.product_id is not null
    and coalesce((select p.sertakan_siklusku
                    from public.digital_products p
                   where p.id = new.product_id), false);
  return new;
end;
$$;

revoke all on function public.bekukan_siklusku_item() from public, anon, authenticated;

create trigger order_items_bekukan_siklusku
  before insert or update of dengan_siklusku_beku on public.order_items
  for each row execute function public.bekukan_siklusku_item();

-- ---------------------------------------------------------------------------
-- digital_entitlements: beku saat terbit, ikut setelan terbaru saat terbit
-- ulang, tidak pernah turun saat akses aktif ditautkan ke pesanan baru.
-- ---------------------------------------------------------------------------
create or replace function public.bekukan_siklusku_akses()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_item boolean;   -- item beku pesanan NEW.pesanan_id untuk produk ini
  v_produk boolean; -- setelan produk saat ini
  v_terbit boolean; -- nilai untuk penerbitan (lahir / terbit ulang)
begin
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

create trigger digital_entitlements_bekukan_siklusku
  before insert or update on public.digital_entitlements
  for each row execute function public.bekukan_siklusku_akses();

-- ---------------------------------------------------------------------------
-- Satu-satunya pertanyaan gerbang /siklusku.
-- ---------------------------------------------------------------------------
create or replace function public.punya_siklusku()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
      from public.digital_entitlements e
      join public.clients c on c.id = e.client_id
     where c.user_id = auth.uid()
       and e.dengan_siklusku
       and e.dicabut_pada is null
       and (e.berlaku_sampai is null or e.berlaku_sampai > now())
  );
$$;

comment on function public.punya_siklusku() is
  'Pemanggil punya akses aktif (belum dicabut, belum kedaluwarsa) yang menyertakan '
  'Siklusku, dari produk mana pun. Dipakai gerbang /siklusku (spec 2026-11-23 rev. 4).';

revoke all on function public.punya_siklusku() from public, anon;
grant execute on function public.punya_siklusku() to authenticated;
