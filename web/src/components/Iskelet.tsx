/** Sayfa yüklenirken gösterilen gri yer tutucular (loading.tsx). Gezinme anında tepki verir. */
export function Cubuk({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-stone-200 ${className}`} />;
}

export function PanelIskeleti() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Yükleniyor">
      <div className="space-y-2">
        <Cubuk className="h-7 w-48" />
        <Cubuk className="h-4 w-72" />
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <li key={i} className="kart space-y-3">
            <Cubuk className="h-5 w-2/3" />
            <Cubuk className="h-4 w-1/2" />
            <Cubuk className="h-3 w-3/4" />
            <div className="border-t border-stone-100 pt-3">
              <Cubuk className="h-4 w-3/5" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TasinmazIskeleti() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Yükleniyor">
      <div className="space-y-2">
        <Cubuk className="h-4 w-28" />
        <Cubuk className="h-7 w-64" />
        <Cubuk className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <section className="kart space-y-4">
          <Cubuk className="h-6 w-40" />
          <Cubuk className="h-28 w-full" />
          <Cubuk className="h-4 w-1/2" />
          <Cubuk className="h-4 w-full" />
          <Cubuk className="h-4 w-5/6" />
        </section>
        <aside className="kart space-y-3">
          <Cubuk className="h-5 w-32" />
          <Cubuk className="h-12 w-full" />
          <Cubuk className="h-12 w-full" />
        </aside>
      </div>
    </div>
  );
}
