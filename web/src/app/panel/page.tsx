import type { Metadata } from "next";
import Link from "next/link";
import { Bildirim } from "@/components/Alan";
import { formatTLKisa, formatSayi, formatTarih } from "@/lib/format";
import { kullaniciGerekli } from "@/lib/oturum";
import { konumAdlari, sonTahminler, tasinmazlarim, telefonuProfileAktar, turAdlari } from "@/lib/veri";

export const metadata: Metadata = { title: "Taşınmazlarım" };

export default async function Panel({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const kullanici = await kullaniciGerekli("/panel");
  const q = await searchParams;
  await telefonuProfileAktar(kullanici);

  const liste = await tasinmazlarim(kullanici.id);
  const [konumlar, turler, tahminler] = await Promise.all([
    konumAdlari(liste.map((t) => t.neighborhood_id)),
    turAdlari(),
    sonTahminler(liste.map((t) => t.id)),
  ]);
  const ad = (kullanici.user_metadata?.full_name as string | undefined)?.split(" ")[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{ad ? `Merhaba ${ad}` : "Taşınmazlarım"}</h1>
          <p className="text-sm text-stone-600">Kayıtlı taşınmazlarınız ve son fiyat önerileri.</p>
        </div>
        <Link href="/tasinmaz/yeni" className="dugme">+ Yeni taşınmaz</Link>
      </div>
      {q.silindi && <Bildirim tur="bilgi">Taşınmaz silindi.</Bildirim>}
      {q.sifre === "yenilendi" && <Bildirim tur="basari">Şifreniz güncellendi.</Bildirim>}

      {liste.length === 0 ? (
        <div className="kart text-center">
          <p className="text-stone-600">Henüz kayıtlı taşınmazınız yok.</p>
          <Link href="/tasinmaz/yeni" className="dugme mt-4">İlk taşınmazınızı ekleyin</Link>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {liste.map((t) => {
            const k = konumlar.get(t.neighborhood_id);
            const p = tahminler.get(t.id);
            const alan = t.gross_area_m2 ?? t.net_area_m2;
            return (
              <li key={t.id}>
                <Link href={`/tasinmaz/${t.id}`} className="kart block transition hover:border-marka-600">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">
                        {turler.get(t.property_type_code ?? "")?.ad ?? "Taşınmaz"}
                        {alan ? ` · ${formatSayi(alan)} m²${t.gross_area_m2 ? "" : " (net)"}` : ""}
                      </p>
                      <p className="text-sm text-stone-600">
                        {k ? `${k.neighborhood_name}, ${k.district_name} / ${k.province_name}` : "Konum"}
                      </p>
                    </div>
                    <span className="shrink-0 rounded bg-stone-100 px-2 py-0.5 text-xs text-stone-600">Satılık</span>
                  </div>
                  <div className="mt-3 border-t border-stone-100 pt-3 text-sm">
                    {p && p.price_lower !== null && p.price_upper !== null ? (
                      <p>
                        <span className="text-stone-500">Son öneri: </span>
                        <span className="font-semibold text-marka-700">
                          {formatTLKisa(p.price_lower)} – {formatTLKisa(p.price_upper)}
                        </span>
                        <span className="text-stone-400"> · {formatTarih(p.created_at)}</span>
                      </p>
                    ) : (
                      <p className="text-stone-500">Henüz fiyat önerisi alınmadı →</p>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
