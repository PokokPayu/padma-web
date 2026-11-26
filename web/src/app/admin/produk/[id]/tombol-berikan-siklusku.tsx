"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { berikanSiklusku } from "../aksi";

/**
 * Tombol "Berikan Siklusku ke N pembeli aktif" (spec 2026-11-23 rev. 5).
 * Dirender hanya bila produk dicentang dan masih ada pembeli aktif tanpa
 * Siklusku — jumlahnya dihitung server dari tabel pembeli di halaman yang sama.
 */
export function TombolBerikanSiklusku({ productId, jumlah }: { productId: string; jumlah: number }) {
  const router = useRouter();
  const [pending, mulai] = useTransition();
  const [pesan, setPesan] = useState<string | null>(null);

  return (
    <div className="mb-3 flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (
            !window.confirm(
              `Berikan akses Siklusku kepada ${jumlah} pembeli aktif produk ini? Pembelian baru tetap mengikuti centang.`,
            )
          ) {
            return;
          }
          mulai(async () => {
            const r = await berikanSiklusku(productId);
            setPesan(r.ok ? `Siklusku diberikan kepada ${r.jumlah} pembeli.` : r.pesan);
            router.refresh();
          });
        }}
        className="rounded-lg bg-panel-ink px-4 py-2 text-[12.5px] font-bold text-panel-surface disabled:opacity-60"
      >
        {pending ? "Memberikan…" : `Berikan Siklusku ke ${jumlah} pembeli aktif`}
      </button>
      {pesan && (
        <span role="status" className="text-[12px] text-panel-muted">
          {pesan}
        </span>
      )}
    </div>
  );
}
