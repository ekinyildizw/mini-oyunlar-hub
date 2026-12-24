# 🎮 Tudy Gaming Hub — by 314 Studios

Arkadaşlarınla **4 haneli oda kodu** veya **davet linki (`?room=KOD`)** üzerinden gerçek zamanlı online oynayabileceğin, kalıcı kullanıcı hesapları, 16 özel WebP karakter avatarı ve **2–8 oyunculu parti oyunlarına** sahip modüler oyun platformu.

Node.js, Express, Socket.io ve Supabase ile geliştirilmiştir; **Render.com** üzerinde tek servis olarak doğrudan yayına alınabilir.

---

## ✨ Özellikler

- **Tudy Gaming Hub (by 314 Studios):** Koyu antrasit / gece mavisi karanlık tema, optimize edilmiş `.webp` oyun kapakları ve karakter avatarlarıyla tamamen Türkçe arayüz.
- **Kalıcı Hesaplar & Supabase Entegrasyonu:**
  - `POST /api/auth/register` — Benzersiz kullanıcı adı + Node.js yerleşik `crypto.scryptSync` (rastgele salt) ile güvenli şifre hashleme.
  - `POST /api/auth/login` — Kalıcı oturum ile giriş.
  - `POST /api/profile/update` — 16 özel `.webp` karakter avatarı ve 8 çerçeve rengi seçimi.
  - **Otomatik Maç İstatistikleri:** Herhangi bir oyun (Taş-Kağıt-Makas, XOX, Kelime Bombası veya Modern İsim-Şehir) tamamlandığında giriş yapmış oyuncuların `games_played` ve kazananın `wins` sayısı Supabase `profiles` tablosunda otomatik artırılır.
  - **Misafir Modu:** Giriş yapmadan takma adla anında oynamak da mümkündür.
- **Aktif Oyunlar:**
  1. **Taş-Kağıt-Makas (2 Oyuncu):** İlk 3 puana ulaşan kazanır, sunucu taraflı hamle gizliliği, geri sayım animasyonu ve Rematch.
  2. **XOX / Tic-Tac-Toe (2 Oyuncu):** Gerçek zamanlı 3x3 strateji düellosu, parlak animasyonlu kazanan çizgisi ve kümülatif oda skoru.
  3. **Kelime Bombası (2–8 Oyuncu):** Lobi ayarları (Serbest hece veya 5 farklı kategori, Yavaş/Normal/Hızlı bomba süresi, Son Kalan can modu veya Hedef Puan modu), fitili yanan/titreyen bomba animasyonu ve tekrar kelime engelleme.
  4. **Modern İsim-Şehir (2–8 Oyuncu):** Çoklu kategori seçimi (8 kategori, en az 3), ayarlanabilir tur süresi (30–90 sn) ve kazanma puanı (100–300), benzersiz (+10) / aynı (+5) otomatik puanlama, çoğunluk itiraz oylaması ve podyum ekranı.
- **Mobil & Responsive Uyum:**
  - `100dvh` yerleşimi, oyun alanında `touch-action: none` ve `user-select: none`, mobil klavye açıldığında taşmayan input/süre düzeni.

---

## 📁 Proje Yapısı

```text
tudy-gaming-hub/
├── server.js                    # Express + Socket.io + Supabase API sunucusu (PORT || 3000)
├── .env.example                 # Ortam değişkenleri şablonu
├── services/
│   ├── catalog.js               # 16 WebP avatar ve 8 çerçeve rengi kataloğu
│   ├── profileStore.js          # Supabase `profiles` veri erişim katmanı
│   └── authService.js           # scryptSync şifre hashleme, oturum token ve profil servisi
├── rooms/
│   └── roomManager.js           # 2–8 kişilik oda, lobi ayarları, davet linki ve kopma yönetimi
├── games/
│   ├── index.js                 # Modüler oyun kayıt defteri (registry)
│   ├── rps.js                   # Taş-Kağıt-Makas sunucu modülü
│   ├── xox.js                   # XOX (Tic-Tac-Toe) sunucu modülü
│   ├── word-bomb.js             # Kelime Bombası sunucu modülü (2–8 oyuncu)
│   └── isim-sehir.js            # Modern İsim-Şehir sunucu modülü (2–8 oyuncu)
├── public/
│   ├── index.html               # Türkçe SPA arayüzü
│   ├── assets/
│   │   ├── avatars/             # 16 adet optimize WebP karakter görseli
│   │   └── thumbnails/          # 4 adet optimize WebP neon oyun kapak görseli
│   ├── css/
│   │   └── style.css            # Koyu antrasit/neon responsive tasarım
│   └── js/
│       ├── avatars.js           # Çerçeveli WebP avatar bileşeni
│       ├── app.js               # Hub, Auth, Profilim, Lobi Ayarları ve Socket.io yöneticisi
│       └── games/
│           ├── rps.js           # Taş-Kağıt-Makas istemci modülü
│           ├── xox.js           # XOX istemci modülü
│           ├── word-bomb.js     # Kelime Bombası istemci modülü
│           └── isim-sehir.js    # Modern İsim-Şehir istemci modülü
└── tests/
    └── smoke.test.js            # Uçtan uca otomatik Auth + 4 oyun entegrasyon testleri
```

---

## 🚀 Yerel Kurulum ve Test

```bash
# 1. Bağımlılıkları kur
npm install

# 2. Ortam değişkenlerini ayarla (.env.example -> .env)
# SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY değerlerini ekle

# 3. Sunucuyu başlat
npm start

# 4. Otomatik uçtan uca testleri çalıştır
npm test
```

---

## ☁️ Render.com Üzerinde Yayınlama

1. Repoyu Render.com'da **New → Web Service** olarak bağla (`Build Command: npm install`, `Start Command: npm start`).
2. **Environment Variables** bölümüne `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` ve isteğe bağlı `SESSION_SECRET` ekle.

---

*Tudy Gaming Hub — by 314 Studios*
