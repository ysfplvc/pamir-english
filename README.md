# Pamir English — PWA Tablet Oyunu

Pamir (3 yaş) için hazırlanmış; **hatasız öğrenme (errorless learning)** ilkelerine dayalı, 14 bölümlü ve 112 özel illüstrasyonlu çevrimdışı çalışabilen **Progressive Web App (PWA)** projesidir.

## Klasör Yapısı
- `index.html`: Ana oyun arayüzü, ses motoru, otomatik tekrar ve Ebeveyn Paneli
- `levels.js`: 14 bölümün ve tüm soruların yapılandırma verisi
- `manifest.json` & `sw.js`: Tablete tam ekran uygulama olarak kurulmasını ve internetsiz çalışmasını sağlayan PWA dosyaları
- `assets/cards/`: Kesilmiş, şeffaf yuvarlak köşeli 112 adet PNG kart görseli
- `assets/icons/`: Tablet ana ekran uygulama ikonları
- `assets/audio/`: İsteğe bağlı özel `.mp3` ses dosyaları klasörü
- `generate_audio.py`: Tüm kelimeleri ve cümleleri Microsoft Nöral Ses (`en-US-AnaNeural`) ile tek tıkla `.mp3` olarak üreten Python betiği

## 1. Stüdyo Kalitesinde Ses Üretimi (İsteğe Bağlı)
Uygulama hiçbir ek dosya olmadan tarayıcının İngilizce ses motoruyla çalışır. Ancak daha sıcak ve doğal bir ses isterseniz terminalde şu iki komutu çalıştırarak tüm `.mp3` dosyalarını `assets/audio/` içine otomatik üretebilirsiniz:
```bash
pip install edge-tts
python generate_audio.py
```
*(Oyun, `assets/audio/` içinde `.mp3` dosyası bulursa otomatik olarak onu çalar; bulamazsa tarayıcı sesini kullanır.)*

## 2. Ebeveyn Paneli Özellikleri
Ana ekranda sağ üstteki **kilit ikonuna (`🔒`) 2.5 saniye basılı tutarak** Ebeveyn Panelini açabilirsiniz:
- **Ekran Süresi & Uyku Kapanışı:** 5–20 dakika arası süre belirleyebilirsiniz. Süre dolduğunda oyun aniden kapanmak yerine *"Clean up time! Bye-bye Pamir!"* diyerek sakin uyku ekranına geçer.
- **Ses Kayıt Stüdyosu:** Herhangi bir soruyu veya kutlama mesajını kendi sesinizle kaydedip tablet hafızasına kaydedebilirsiniz.
- **Editör Modu:** Kreşte o hafta öğrenilen kelimeleri veya Pamir'in kendi oyuncaklarının fotoğraflarını ekleyerek yeni bölümler oluşturabilirsiniz.

## 3. Tablete Kurulum
1. Klasörü **Netlify**, **GitHub Pages** veya kendi HTTPS sunucunuza yükleyin (veya yerel ağda HTTPS üzerinden açın).
2. Tablet tarayıcısında bağlantıyı açıp menüden **"Ana Ekrana Ekle / Uygulamayı Yükle"** seçeneğine dokunun.
