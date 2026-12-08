import Link from "next/link";

export default function Bulunamadi() {
  return (
    <div className="mx-auto max-w-md space-y-4 text-center">
      <h1 className="text-2xl font-bold">Sayfa bulunamadı</h1>
      <p className="text-stone-600">Aradığınız sayfa yok ya da size ait değil.</p>
      <Link href="/panel" className="dugme">Taşınmazlarıma dön</Link>
    </div>
  );
}
