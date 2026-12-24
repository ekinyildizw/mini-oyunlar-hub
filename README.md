# 🎮 Tudy Gaming Hub — by 314 Studios

Arkadaşlarınla **4 haneli oda kodu** veya **davet linki (`?room=KOD`)** üzerinden gerçek zamanlı online oynayabileceğin, kalıcı kullanıcı hesapları ve tatlı karakter (avatar) özelleştirmesine sahip modüler oyun platformu.

Node.js, Express, Socket.io ve Supabase ile geliştirilmiştir; **Render.com** üzerinde tek servis olarak doğrudan yayına alınabilir.

---

## ✨ Özellikler

- **Tudy Gaming Hub (by 314 Studios):** Koyu mavi-gri / antrasit karanlık tema ve tamamen Türkçe arayüz.
- **Kalıcı Hesaplar & Supabase Entegrasyonu:**
  - `POST /api/auth/register` — Benzersiz kullanıcı adı + Node.js yerleşik `crypto.scryptSync` (rastgele salt) ile güvenli şifre hashleme.
  - `POST /api/auth/login` — Kalıcı oturum ile giriş.
  - `POST /api/profile/update` — 16 tatlı oyun karakteri (Ninja, Robot, Kedi, Uzaylı, Şövalye, Büyücü, Tilki, Astronot, Panda, Ejderha, Baykuş, Ahtapot, Hayalet, Tekboynuz, Kaplan, Kurbağa) ve 8 çerçeve rengi seçimi.
  - **Otomatik Maç İstatistikleri:** Taş-Kağıt-Makas veya XOX maçı tamamlandığında giriş yapmış oyuncuların `games_played` ve kazananın `wins` sayısı Supabase `profiles` tablosunda otomatik artırılır.
  - **Misafir Modu:** Giriş yapmadan takma adla anında oynamak da mümkündür.
- **Aktif Oyun 1 — Taş-Kağıt-Makas (Online):**
  - 2 kişilik gerçek zamanlı düello (**İlk 3 puana ulaşan kazanır**).
  - Sunucu taraflı hamle gizliliği, senkronize geri sayım animasyonu, tur özeti ve tek tıkla **Tekrar Oyna (Rematch)**.
- **Aktif Oyun 2 — XOX (Tic-Tac-Toe):**
  - 2 kişilik gerçek zamanlı 3x3 online strateji maçı.
  - Sunucu taraflı hamle doğrulama, aktif sıra vurgusu, parlak animasyonlu kazanan 3'lü çizgisi, kümülatif oda skoru ve **Tekrar Oyna (Rematch)**.
- **Mobil & Responsive Uyum:**
  - `100vh` yerine `100dvh`, oyun alanında `touch-action: none` ve `user-select: none`, rahat dokunulabilir (`>= 44x44px`) butonlar ve XOX kareleri.

---

## 📁 Proje Yapısı

```text
tudy-gaming-hub/
├── server.js                 # Express + Socket.io + Supabase API sunucusu (PORT || 3000)
├── .env.example              # Ortam değişkenleri şablonu
├── services/
│   ├── catalog.js            # 16 avatar ve 8 çerçeve rengi kataloğu
│   ├── profileStore.js       # Supabase `profiles` veri erişim katmanı
│   └── authService.js        # scryptSync şifre hashleme, oturum token ve profil servisi
├── rooms/
│   └── roomManager.js        # Oda oluşturma, katılma, kod üretimi, kopma ve maç istatistik kancası
├── games/
│   ├── index.js              # Modüler oyun kayıt defteri (registry)
│   ├── rps.js                # Taş-Kağıt-Makas sunucu oyun mantığı
│   └── xox.js                # XOX (Tic-Tac-Toe) sunucu oyun mantığı
├── public/
│   ├── index.html            # Türkçe SPA arayüzü (Hub, Lobi, Profilim, Giriş/Kayıt)
│   ├── css/
│   │   └── style.css         # Antrasit karanlık tema & tam responsive tasarım
│   └── js/
│       ├── avatars.js        # Ortak çerçeveli avatar bileşeni
│       ├── app.js            # Hub, Auth, Profilim, Lobi ve Socket.io yöneticisi
│       └── games/
│           ├── rps.js        # Taş-Kağıt-Makas istemci modülü
│           └── xox.js        # XOX (Tic-Tac-Toe) istemci modülü
└── tests/
    └── smoke.test.js         # Uçtan uca otomatik Auth + RPS + XOX testleri
```

---

## 🚀 Yerel Kurulum ve Çalıştırma

Gereksinim: **Node.js 18+**

```bash
# 1. Bağımlılıkları kur
npm install

# 2. Ortam değişkenlerini ayarla (.env.example dosyasını .env olarak kopyala)
# SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY değerlerini doldur

# 3. Sunucuyu başlat
npm start
```

Uygulama varsayılan olarak **`http://localhost:3000`** adresinde çalışır.

### Supabase `profiles` Tablo Şeması
Sunucu aşağıdaki sütunlara sahip `profiles` tablosuyla çalışır:
- `id` (uuid / primary key)
- `username` (text, unique)
- `password_hash` (text)
- `avatar` (text)
- `frame_color` (text)
- `wins` (integer, default `0`)
- `games_played` (integer, default `0`)

### Otomatik Testleri Çalıştırma

```bash
npm test
```

---

## ☁️ Render.com Üzerinde Yayınlama

1. Bu repoyu Render.com'da **New → Web Service** olarak bağla.
2. Ayarlar:
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
3. **Environment Variables** bölümüne şu değişkenleri ekle:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SESSION_SECRET` (isteğe bağlı, uzun rastgele bir anahtar)

---

*Tudy Gaming Hub — by 314 Studios*
