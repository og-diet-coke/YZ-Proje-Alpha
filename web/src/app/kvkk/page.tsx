import type { Metadata } from "next";
import { KVKK_SURUM, veriSorumlusu } from "@/lib/kvkk";

export const metadata: Metadata = { title: "Kişisel verilerin korunması — Aydınlatma metni" };

/** 6698 sayılı KVKK md. 10 ve Aydınlatma Yükümlülüğü Tebliği'ndeki başlıklara göre hazırlanmıştır.
 *  Ders projesi taslağıdır; gerçek ticari kullanımda hukuki inceleme gerekir (docs/web/konusma-ozeti.md). */
export default function Kvkk() {
  const vs = veriSorumlusu();
  const iletisim = vs.eposta ? <a className="text-marka-700 underline" href={`mailto:${vs.eposta}`}>{vs.eposta}</a> : "[iletişim adresi henüz tanımlanmadı]";
  return (
    <article className="mx-auto max-w-3xl space-y-6 text-sm leading-6 text-stone-700">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-stone-900">Kişisel Verilerin İşlenmesine İlişkin Aydınlatma Metni</h1>
        <p className="text-stone-500">Sürüm: {KVKK_SURUM} · Alpha Emlak</p>
      </header>

      <Bolum baslik="1. Veri sorumlusu">
        Kişisel verileriniz, 6698 sayılı Kişisel Verilerin Korunması Kanunu (“KVKK”) uyarınca veri sorumlusu sıfatıyla{" "}
        <strong>{vs.ad ?? "[veri sorumlusu adı henüz tanımlanmadı]"}</strong> tarafından aşağıda açıklanan kapsamda işlenir.
        İletişim: {iletisim}.
      </Bolum>

      <Bolum baslik="2. İşlenen kişisel veriler">
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Kimlik:</strong> ad soyad.</li>
          <li><strong>İletişim:</strong> e-posta adresi, telefon numarası.</li>
          <li><strong>Taşınmaz bilgileri:</strong> il, ilçe, mahalle, isteğe bağlı sokak/cadde adı, taşınmaz türü, alan, bina yaşı, kat bilgileri.</li>
          <li><strong>İşlem kayıtları:</strong> size verilen fiyat önerileri ve tarihleri.</li>
          <li><strong>Geri bildirim:</strong> isteğe bağlı geri bildirim formunu doldurursanız verdiğiniz yanıtlar.</li>
          <li><strong>İşlem güvenliği:</strong> şifreniz (yalnızca geri döndürülemez biçimde özetlenmiş olarak), oturum bilgileri ve
            altyapı sağlayıcılarının tuttuğu teknik kayıtlar (ör. IP adresi, erişim zamanı).</li>
        </ul>
        <p className="mt-2">Kapı/daire numarası, tapu bilgisi veya kimlik numarası istenmez. Sokak adı yalnızca size gösterilir;
          fiyat hesaplamasında ve model eğitiminde kullanılmaz.</p>
      </Bolum>

      <Bolum baslik="3. İşleme amaçları">
        <ul className="list-disc space-y-1 pl-5">
          <li>Hesabınızın oluşturulması, giriş ve şifre sıfırlama işlemlerinin yürütülmesi,</li>
          <li>girdiğiniz taşınmaz için fiyat önerisi hesaplanması ve önceki önerilerinizin size gösterilmesi,</li>
          <li>hizmetin güvenliğinin sağlanması ve kötüye kullanımın önlenmesi,</li>
          <li>isteğe bağlı geri bildirim formunu doldurmanız hâlinde yanıtlarınızın hataların giderilmesi ve hizmetin
            geliştirilmesi için değerlendirilmesi,</li>
          <li>yalnızca ayrıca izin vermeniz hâlinde: taşınmaz bilgilerinizin, adınız ve iletişim bilgileriniz ayrılarak
            fiyat tahmin modelinin geliştirilmesinde kullanılması.</li>
        </ul>
      </Bolum>

      <Bolum baslik="4. Hukuki sebepler ve toplama yöntemi">
        Verileriniz, kayıt, taşınmaz ve geri bildirim formlarını doldurmanız yoluyla elektronik ortamda toplanır. Hesap, fiyat önerisi ve
        güvenlik amaçlı işlemeler KVKK md. 5/2-(c) (bir sözleşmenin kurulması veya ifasıyla doğrudan ilgili olması) ve
        md. 5/2-(f) (temel hak ve özgürlüklerinize zarar vermemek kaydıyla meşru menfaat) hukuki sebeplerine; model
        geliştirme amaçlı kullanım ise md. 5/1 uyarınca <strong>açık rızanıza</strong> dayanır. Açık rıza vermemeniz
        hizmetten yararlanmanızı engellemez.
      </Bolum>

      <Bolum baslik="5. Aktarım">
        Hizmet, bulut altyapı sağlayıcıları üzerinde çalışır: veri tabanı ve kimlik doğrulama (Supabase), web sitesinin
        barındırılması (Vercel), fiyat hesaplama servisi (Render), e-posta gönderimi için kullanılan e-posta servisi ve kayıt,
        giriş ve şifre yenileme formlarındaki robot doğrulaması (Cloudflare Turnstile; tarayıcı ve bağlantı bilgilerinizi
        yalnızca otomatik saldırıları ayırt etmek için işler). Bu
        sağlayıcıların sunucuları yurt dışında bulunabilir; aktarım KVKK md. 8 ve md. 9 çerçevesinde, yalnızca hizmetin
        sunulması için gerekli ölçüde yapılır. Verileriniz pazarlama amacıyla üçüncü kişilerle paylaşılmaz veya satılmaz.
      </Bolum>

      <Bolum baslik="6. Saklama süresi">
        Verileriniz hesabınız açık kaldığı sürece saklanır. Bir taşınmazı sildiğinizde taşınmaz kaydı silinir.
        <strong> Hesabım</strong> sayfasından hesabınızı sildiğinizde hesabınız, kimlik ve iletişim bilgileriniz,
        taşınmazlarınız, fiyat önerileriniz ve geri bildirim yanıtlarınız kalıcı olarak silinir. Altyapı sağlayıcılarının
        yedeklerinde sınırlı bir süre daha bulunabilir ve bu süre sonunda kendiliğinden silinir.
      </Bolum>

      <Bolum baslik="7. Haklarınız (KVKK md. 11)">
        Verilerinizin işlenip işlenmediğini öğrenme, bilgi talep etme, işleme amacını öğrenme, aktarıldığı kişileri bilme,
        eksik veya yanlış işlenmişse düzeltilmesini, KVKK md. 7 şartlarında silinmesini veya yok edilmesini isteme, bu
        işlemlerin aktarıldığı kişilere bildirilmesini isteme, otomatik analiz sonucu aleyhinize bir sonuç çıkmasına itiraz
        etme ve kanuna aykırı işleme nedeniyle zarara uğramanız hâlinde zararın giderilmesini talep etme haklarına sahipsiniz.
        Taleplerinizi {iletisim} adresine iletebilirsiniz; talepler en geç 30 gün içinde ücretsiz olarak sonuçlandırılır.
      </Bolum>

      <p className="rounded-md bg-stone-100 p-3 text-xs text-stone-500">
        Fiyat önerileri tahmindir ve ekspertiz raporu yerine geçmez.
      </p>
    </article>
  );
}

function Bolum({ baslik, children }: { baslik: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold text-stone-900">{baslik}</h2>
      <div>{children}</div>
    </section>
  );
}
