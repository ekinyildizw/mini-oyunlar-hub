# 🎮 Mini Oyunlar Hub

Arkadaşlarınla **4 haneli oda kodu** veya **davet linki (`?room=KOD`)** üzerinden gerçek zamanlı online oynayabileceğin, yeni oyunlar eklemeye uygun modüler bir web uygulaması.

Node.js, Express ve Socket.io ile geliştirilmiştir; **Render.com** üzerinde tek servis olarak doğrudan yayına alınabilir.

---

## ✨ Özellikler

- **Oyun Merkezi (Hub):** Aktif oyunların ve yakında eklenecek oyunların kartlar halinde listelendiği modern Türkçe arayüz.
- **Modüler Mimari:** Her oyun kendi sunucu (`games/<oyun>.js`) ve istemci (`public/js/games/<oyun>.js`) modülünde izole çalışır.
- **Oda ve Eşleşme Sistemi (Socket.io):**
  - Takma ad ile **Oda Oluştur** veya **Odaya Katıl**.
  - Okunması kolay 4 haneli büyük harfli oda kodu (örn: `K7M2`).
  - **Davet Linkini Kopyala (`?room=KOD`):** Linke tıklayan arkadaşın yalnızca takma adını yazıp doğrudan odaya katılır.
  - Oyunculardan biri bağlantıyı koparırsa diğer oyuncuya temiz bildirim ve lobiye/merkeze dönme seçeneği sunulur.
- **İlk Oyun — Taş-Kağıt-Makas (Online):**
  - 2 kişilik gerçek zamanlı düello (**İlk 3 puana ulaşan kazanır**).
  - Tüm hamle gizliliği ve kazanan hesaplaması sunucu tarafında yapılır; iki taraf da seçimini kilitlemeden rakibin hamlesi asla paylaşılmaz.
  - Senkronize geri sayım/açılış animasyonu, skor tablosu, tur özeti ve tek tıkla **Tekrar Oyna (Rematch)**.
- **Karanlık Tema ve Mobil Uyum:**
  - Göz yormayan koyu mavi-gri / antrasit tema ve yumuşak geçiş animasyonları.
  - Mobil adres çubuğu kaymalarını önleyen `100dvh` yerleşimi, oyun alanında `touch-action: none` & `user-select: none` ve rahat dokunulabilir (`>= 44x44px`) butonlar.

---

## 📁 Proje Yapısı

```text
mini-oyunlar-hub/
├── server.js               # Express + Socket.io sunucusu (PORT || 3000)
├── rooms/
│   └── roomManager.js      # Oda oluşturma, katılma, kod üretimi ve kopma yönetimi
├── games/
│   ├── index.js            # Modüler oyun kayıt defteri (registry)
│   └── rps.js              # Taş-Kağıt-Makas sunucu oyun mantığı
├── public/
│   ├── index.html          # Türkçe SPA arayüz iskeleti
│   ├── css/
│   │   └── style.css       # Koyu antrasit responsive tasarım
│   └── js/
│       ├── app.js          # Hub, lobi, davet linki ve Socket.io istemci yöneticisi
│       └── games/
│           └── rps.js      # Taş-Kağıt-Makas istemci arayüz modülü
├── tests/
│   └── smoke.test.js       # Uçtan uca otomatik sunucu + Socket.io testleri
└── package.json
```

---

## 🚀 Yerel Kurulum ve Çalıştırma

Gereksinim: **Node.js 18+**

```bash
# 1. Bağımlılıkları kur
npm install

# 2. Sunucuyu başlat
npm start
```

Uygulama varsayılan olarak **`http://localhost:3000`** adresinde açılır. İki farklı tarayıcı sekmesi (veya bir masaüstü + bir telefon) açarak oda oluşturup gerçek zamanlı test edebilirsin.

### Otomatik Testleri Çalıştırma

```bash
npm test
```

---

## ☁️ Render.com Üzerinde Yayınlama

1. Bu repoyu GitHub hesabında tut.
2. [Render.com](https://render.com) panelinden **New → Web Service** seçeneğine tıkla ve repoyu bağla.
3. Ayarları şu şekilde bırak:
   - **Runtime:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
4. Sunucu otomatik olarak `process.env.PORT` değişkenini dinler ve `/health` sağlık kontrolü ucunu sunar.

---

## 🧩 Yeni Bir Mini Oyun Nasıl Eklenir?

1. **`games/<oyunId>.js`** dosyasını oluşturup `meta` (oyun kartı bilgileri) ve `createSession(room, emitToPlayer, options)` fonksiyonunu export et.
2. **`games/index.js`** içindeki `ACTIVE_GAMES` nesnesine yeni oyun modülünü ekle.
3. **`public/js/games/<oyunId>.js`** istemci dosyasını oluşturup `window.MiniGames.<oyunId> = { mount }` şeklinde kaydet ve `public/index.html` içine `<script>` olarak ekle.

Oda sistemi, davet linki ve kopma bildirimleri yeni oyunun için otomatik olarak çalışır!
