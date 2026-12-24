# 🎮 Tudy Gaming Hub — by 314 Studios

Arkadaşlarınla **4 haneli oda kodu** veya **davet linki (`?room=KOD`)** üzerinden gerçek zamanlı online oynayabileceğin, kalıcı kullanıcı hesapları, 16 özel WebP karakter avatarı ve **7 aktif çevrimiçi oyuna** sahip modüler oyun platformu.

Node.js, Express, Socket.io ve Supabase ile geliştirilmiştir; **Render.com** üzerinde tek servis olarak doğrudan yayına alınabilir.

---

## ✨ Aktif Oyunlar (7 Oyun)

1. **Taş-Kağıt-Makas (2 Oyuncu):** İlk 3 puana ulaşan kazanır, sunucu taraflı hamle gizliliği, geri sayım animasyonu ve Rematch.
2. **XOX / Tic-Tac-Toe (2 Oyuncu):** Gerçek zamanlı 3x3 strateji düellosu, parlak animasyonlu kazanan çizgisi ve kümülatif oda skoru.
3. **Kelime Bombası (2–8 Oyuncu):** Serbest hece veya 5 kategori, Yavaş/Normal/Hızlı bomba süresi, Son Kalan can modu veya Hedef Puan modu.
4. **Modern İsim-Şehir (2–8 Oyuncu):** 8 kategoriden çoklu seçim, tekrarsız Türkçe harf, `+10/+5` otomatik puanlama, çoğunluk itiraz oylaması ve podyum.
5. **Codenames / Kod Adları (4–8 Oyuncu):** 300+ Türkçe kelime havuzu, Kırmızı/Mavi takım ve Spymaster/Ajan rol seçimi, gizli 5x5 harita, takım arkadaşı öneri avatar rozetleri ve Suikastçı kartı.
6. **8-Top Bilardo (2 Oyuncu):** Sunucu taraflı 2D fizik motorlu HTML5 Canvas bilardo, canlı nişan lazeri, Düz/Çizgili grup kuralları, El Topu (Ball-in-Hand) ve 8-Top finali.
7. **UNO (2–8 Oyuncu):** Tam 108 kartlık deste, Atla / Yön Değiştir / +2 / +4 üst üste ekleme, Joker renk seçimi, **"UNO!"** ve yakalama (+2 ceza) mekaniği.

---

## 🔐 Hesaplar, Avatarlar ve Supabase

- `POST /api/auth/register` — Benzersiz kullanıcı adı + Node.js `crypto.scryptSync` (rastgele salt) şifre güvenliği.
- `POST /api/auth/login` — Kalıcı oturum ile giriş.
- `POST /api/profile/update` — 16 optimize `.webp` karakter avatarı ve 8 çerçeve rengi seçimi.
- Herhangi bir oyun tamamlandığında giriş yapmış oyuncuların `games_played` ve kazanan(lar)ın `wins` sayısı Supabase `profiles` tablosunda otomatik artırılır.

---

## 🚀 Yerel Kurulum ve Test

```bash
npm install
# .env.example dosyasını .env olarak kopyalayıp SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY ekle
npm start
npm test
```

---

*Tudy Gaming Hub — by 314 Studios*
