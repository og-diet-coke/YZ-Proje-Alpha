import type { Metadata } from "next";
import Link from "next/link";
import { Bildirim } from "@/components/Alan";
import { TasinmazKarti } from "@/components/TasinmazKarti";
import { kullaniciGerekli } from "@/lib/oturum";
import { konumAdlari, tasinmazlarim, telefonuProfileAktar, turAdlari } from "@/lib/veri";

export const metadata: Metadata = { title: "Taşınmazlarım" };

export default async function Panel({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const kullanici = await kullaniciGerekli("/panel");
  const q = await searchParams;

  // Telefon aktarımı yalnızca ilk girişte bir şey yazar; beklemeyi uzatmasın diye diğer okumalarla paralel.
  const [{ liste, ozetler: tahminler }, turler] = await Promise.all([
    tasinmazlarim(kullanici.id),
    turAdlari(),
    telefonuProfileAktar(kullanici),
  ]);
  const konumlar = await konumAdlari(liste.map((t) => t.neighborhood_id)); // çoğunlukla bellekten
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
      {liste.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-marka-100 bg-marka-50 px-4 py-3 text-sm">
          <span className="text-marka-800">Siteyi denediniz mi? Hataları ve istediğiniz özellikleri bize iletin.</span>
          <Link href="/geri-bildirim" className="font-medium text-marka-700 hover:underline">Geri bildirim ver →</Link>
        </div>
      )}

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
