import Link from "next/link";
import { oturumKullanicisi } from "@/lib/oturum";
import { Bildirim } from "@/components/Alan";
import { kiraModeliVar } from "@/lib/veri";

const ADIMLAR = [
  ["Hesap oluşturun", "E-posta ve telefonunuzla birkaç saniyede kayıt olun."],
  ["Evinizi tanımlayın", "İl, ilçe, mahalle, alan, bina yaşı ve kat bilgilerini girin. Bilmediğiniz alanları boş bırakabilirsiniz."],
  ["Fiyat aralığını görün", "Hesaplayıcımız benzer ilanlara bakarak bir fiyat aralığı ve bu fiyatı neyin etkilediğini gösterir."],
] as const;

export default async function AnaSayfa({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [kullanici, q] = await Promise.all([oturumKullanicisi(), searchParams]);
  // model_versions yalnızca giriş yapmış kullanıcıya okunur; girişsizken "yakında" yazılır.
  const kira = kullanici ? await kiraModeliVar() : false;
  return (
    <div className="space-y-10">
      {q.hesap === "silindi" && !kullanici && (
        <Bildirim tur="bilgi">Hesabınız ve tüm verileriniz silindi. Bizi denediğiniz için teşekkürler.</Bildirim>
      )}
      <section className="space-y-4 py-6">
        <h1 className="max-w-2xl text-3xl font-bold leading-tight sm:text-4xl">
          Evinizi satmadan önce <span className="text-marka-700">doğru fiyatı</span> öğrenin.
        </h1>
        <p className="max-w-2xl text-stone-600">
          Alpha Emlak, girdiğiniz bilgilere ve bölgedeki ilan verilerine dayanarak evinize bir satış fiyat aralığı önerir;
          fiyatı hangi özelliklerin yukarı ya da aşağı çektiğini de açıkça gösterir.
        </p>
        <div className="flex flex-wrap gap-3">
          {kullanici ? (
            <>
              <Link href="/tasinmaz/yeni" className="dugme">Fiyat önerisi al</Link>
              <Link href="/panel" className="dugme-ikincil">Taşınmazlarım</Link>
            </>
          ) : (
            <>
              <Link href="/kayit" className="dugme">Ücretsiz başla</Link>
              <Link href="/giris" className="dugme-ikincil">Giriş yap</Link>
            </>
          )}
        </div>
      </section>
      <section className="grid gap-4 sm:grid-cols-3">
        {ADIMLAR.map(([baslik, metin], i) => (
          <div key={baslik} className="kart">
            <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-marka-100 font-bold text-marka-700">{i + 1}</div>
            <h2 className="font-semibold">{baslik}</h2>
            <p className="mt-1 text-sm text-stone-600">{metin}</p>
          </div>
        ))}
      </section>
      <p className="text-xs text-stone-500">
        {kira
          ? "Kiralık öneriler, evin tahmini satış değerinin TCMB'nin il için yayımladığı kira/fiyat oranıyla aylık kiraya çevrilmesiyle hesaplanır. "
          : "Şimdilik satılık konutlar için öneri veriliyor; kiralık yakında. "}
        Fiyat önerileri 2024 İzmir ilan verisiyle eğitilmiş bir modele dayanır; diğer illerde fiyat düzeyi TCMB il ortalamasına göre ayarlanır (Kaynak: TCMB EVDS).
      </p>
    </div>
  );
}
