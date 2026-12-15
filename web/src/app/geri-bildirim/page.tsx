import type { Metadata } from "next";
import Link from "next/link";
import { GeriBildirimFormu } from "./GeriBildirimFormu";
import { Bildirim } from "@/components/Alan";
import { kullaniciGerekli } from "@/lib/oturum";

export const metadata: Metadata = { title: "Geri bildirim" };

export default async function GeriBildirim({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await kullaniciGerekli("/geri-bildirim");
  const q = await searchParams;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Geri bildirim</h1>
        <p className="text-sm text-stone-600">
          Site yeni; deneyiminizi bilmek onu geliştirmemize çok yardımcı olur. 2–3 dakika sürer, tüm sorular isteğe bağlıdır.
        </p>
      </div>
      {q.tesekkurler ? (
        <Bildirim tur="basari">
          Teşekkürler, yanıtlarınız alındı. İsterseniz daha sonra yeni bir geri bildirim de gönderebilirsiniz.{" "}
          <Link href="/panel" className="font-medium underline">Taşınmazlarıma dön</Link>
        </Bildirim>
      ) : (
        <GeriBildirimFormu />
      )}
    </div>
  );
}
