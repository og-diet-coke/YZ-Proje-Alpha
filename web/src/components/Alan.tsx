/** Etiket + girdi + hata mesajı (sunucu ve istemci bileşenlerinde kullanılabilir). */
export function Alan({
  ad, etiket, hata, aciklama, children,
}: { ad: string; etiket: string; hata?: string; aciklama?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={ad} className="etiket">{etiket}</label>
      {children}
      {aciklama && !hata && <p className="mt-1 text-xs text-stone-500">{aciklama}</p>}
      {hata && <p id={`${ad}-hata`} className="hata" role="alert">{hata}</p>}
    </div>
  );
}

export function Bildirim({ tur, children }: { tur: "hata" | "bilgi" | "basari" | "uyari"; children: React.ReactNode }) {
  const renk = {
    hata: "border-red-200 bg-red-50 text-red-800",
    bilgi: "border-sky-200 bg-sky-50 text-sky-900",
    basari: "border-emerald-200 bg-emerald-50 text-emerald-900",
    uyari: "border-amber-200 bg-amber-50 text-amber-900",
  }[tur];
  return <div role={tur === "hata" ? "alert" : "status"} className={`rounded-md border px-4 py-3 text-sm ${renk}`}>{children}</div>;
}
