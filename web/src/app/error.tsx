"use client";

export default function Hata({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md space-y-4 text-center">
      <h1 className="text-2xl font-bold">Bir şeyler ters gitti</h1>
      <p className="text-stone-600">Sayfa yüklenirken bir hata oluştu. Bağlantınızı kontrol edip tekrar deneyin.</p>
      <button className="dugme" onClick={reset}>Tekrar dene</button>
    </div>
  );
}
