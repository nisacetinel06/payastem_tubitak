import { CalendarDays, MapPin, Users, Clock3, Sprout, ArrowDown, GraduationCap, Phone, Mail, Instagram } from 'lucide-react'
import { asset } from '../lib/basePath'

const days = [
  ['1. Gün', 'PayaStem Yapay Zeka Merkezi', 'Veriyi hisset, anla, keşfet. Araştırma sorusu hakkında veri topla; veri topluluğunun grafiklerini çiz ve anlamlandır.'],
  ['2. Gün', 'PayaStem Yapay Zeka Merkezi', 'Arduino ve sensörlerle veri topla, yapay zekâyla toplanan veriyi anlamlandır.'],
  ['3. Gün', 'Sokullu Mehmet Paşa Külliyesi', 'Tarihî mekânda çevre izleme ve uzman etkinlikleri.'],
  ['4. Gün', 'İskenderun Teknik Üniversitesi', 'Bilgisayar ve fen laboratuvarı uygulamaları, yapay zekâ.'],
  ['5. Gün', 'Payas TürkYurdu Parkı', 'Bir veri topluluğunu analiz et; disiplinlerarası yaklaşımlar ve yapay zekâyla veriyi çeşitlendir, analiz et.'],
]

export function InfoPanel({ onApply }: { onApply: () => void }) {
  return (
    <header className="hero">
      <div className="hero-inner">
        <div className="brand">
          <span className="brand-mark"><Sprout size={24} /></span>
          <span>PAYA<b>STEM</b></span>
          <i />
          <small>YAPAY ZEKA MERKEZİ</small>
        </div>

        <div className="hero-top">
          <div className="hero-copy">
            <p className="eyebrow top-label">TÜBİTAK 4004 · DOĞA EĞİTİMİ VE BİLİM OKULLARI</p>
            <h1>Payas'ın Çevre Dedektifleri <em>Yapay Zekâ ile İz Sürüyor</em></h1>
            <p className="intro">Payas'ın havasını, toprağını ve suyunu yapay zekâ ve sensörlerle inceleyecek, verilerle çözüm üreten bir dedektif ekibi kuruyoruz!</p>
            <div className="hero-actions">
              <button className="apply-btn" onClick={onApply}>Başvuruya git <ArrowDown size={17} /></button>
              <span className="hero-date"><CalendarDays size={16} /> 01 Şubat – 15 Mart 2027</span>
            </div>
          </div>
          <div className="hero-media">
            <figure className="hero-image">
              <img src={asset('gorseller/sehir-sensor.png')} alt="Fabrika dumanını ölçen bir sensör ve verileri işleyen yapay zekâ ağı" width={1136} height={776} />
            </figure>
            <figure className="hero-inset">
              <img src={asset('gorseller/veri-analizi.png')} alt="Büyüteç altında çevre verisi grafiği ve bir mikroçip" width={1133} height={836} loading="lazy" />
            </figure>
            <div className="hero-badge">
              <span><GraduationCap size={18} /></span>
              <div><strong>40 öğrenci</strong><small>5 gün · ücretsiz katılım</small></div>
            </div>
          </div>
        </div>

        <div className="facts">
          <article><span><Users /></span><div><small>Kimler başvurabilir?</small><strong>Hatay'da lise öğrencileri</strong></div></article>
          <article><span><Users /></span><div><small>Seçilecek öğrenci</small><strong>40 öğrenci</strong></div></article>
          <article><span><CalendarDays /></span><div><small>Başvuru tarihleri</small><strong>01 Şubat – 15 Mart 2027</strong></div></article>
          <article><span><Clock3 /></span><div><small>Süre ve katılım</small><strong>5 gün · Katılım ücretsiz</strong><small>Öğle yemeği ve 2 ara öğün ücretsizdir.</small></div></article>
        </div>

        <section className="route" aria-labelledby="route-title">
          <div className="timeline-heading">
            <span className="eyebrow">KEŞİF ROTAMIZ</span>
            <h2 id="route-title">Neler yapacağız?</h2>
          </div>
          <ol className="timeline">
            {days.map(([day, place, text], i) => (
              <li key={day} className="day-card">
                <div className="day-meta"><span className="day-dot">0{i + 1}</span><small>{day}</small></div>
                <strong>{place}</strong>
                <p>{text}</p>
              </li>
            ))}
          </ol>
          <div className="arrival"><MapPin size={18} /><span>Her gün saat <b>09.30'da</b> PayaStem Yapay Zeka Merkezi'nde olunacaktır.</span></div>
        </section>

        <section className="contact" aria-labelledby="contact-title">
          <div className="contact-copy">
            <span className="eyebrow">İLETİŞİM</span>
            <h2 id="contact-title">Sorunuz mu var? Bize ulaşın</h2>
            <p>Başvuru ve program hakkındaki sorularınız için bizimle iletişime geçebilir, çalışmalarımızı Instagram'dan takip edebilirsiniz.</p>
          </div>
          <ul className="contact-list">
            <li><a href="tel:+905478313151"><span><Phone size={18} /></span><div><small>Telefon</small><strong>0547 831 31 51</strong></div></a></li>
            <li><a href="mailto:info@payastem.com"><span><Mail size={18} /></span><div><small>E-posta</small><strong>info@payastem.com</strong></div></a></li>
            <li><a href="https://www.instagram.com/cevrededektifleri/" target="_blank" rel="noopener noreferrer"><span className="insta"><Instagram size={18} /></span><div><small>Instagram</small><strong>@cevrededektifleri</strong></div></a></li>
          </ul>
        </section>
      </div>
    </header>
  )
}
