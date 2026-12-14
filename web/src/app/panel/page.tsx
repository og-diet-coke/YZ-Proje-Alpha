import type { Metadata } from "next";
import Link from "next/link";
import { Bildirim } from "@/components/Alan";
import { TasinmazKarti } from "@/components/TasinmazKarti";
import { kullaniciGerekli } from "@/lib/oturum";
import { konumAdlari, tahminOzetleri, tasinmazlarim, telefonuProfileAktar, turAdlari } from "@/lib/veri";

export const metadata: Metadata = { title: "Taşınmazlarım" };

export default async function Panel({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const kullanici = await kullaniciGerekli("/panel");
  const q = await searchParams;
  await telefonuProfileAktar(kullanici);

  const liste = await tasinmazlarim(kullanici.id);
  const [konumlar, turler, tahminler] = await Promise.all([
    konumAdlari(liste.map((t) => t.neighborhood_id)),
    turAdlari(),
    tahminOzetleri(liste.map((t) => t.id)),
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

      {liste.length === 0 ? (
        <div className="kart text-center">
          <p className="text-stone-600">Henüz kayıtlı taşınmazınız yok.</p>
          <Link href="/tasinmaz/yeni" className="dugme mt-4">İlk taşınmazınızı ekleyin</Link>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {liste.map((t) => (
            <li key={t.id}>
              <TasinmazKarti
                t={t}
                konum={konumlar.get(t.neighborhood_id)}
                tur={turler.get(t.property_type_code ?? "")}
                ozet={tahminler.get(t.id)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
