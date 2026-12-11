# Pamir English v2.0 — Antigravity IDE ve Kurulum Rehberi

Bu paket, **Pamir English v2.0** sürümünün **Bölüm 1–26 + Özel Konuşma/Ses/Görev Modları** dahil tam kod altyapısını içerir. Antigravity IDE üzerinde yapay zekâ kullanım limitinizi harcamadan doğrudan kurulum ve ses üretimi yapmanız için hazırlanmıştır.

## 1. Dosya Yerleşimi (Sürükle-Bırak)
1. Bu ZIP içindeki **4 kod dosyasını** (`index.html`, `levels.js`, `generate_audio.py`, `sw.js`) bilgisayarınızdaki `Pamir_English_PWA` klasörünün içine kopyalayın ve **hedefteki dosyaları değiştir** seçeneğini onaylayın.
2. Daha önce indirdiğiniz `Pamir_English_Bolum_15_26_Kart_Setleri.zip` dosyasındaki `assets/cards/` klasörünün içindeki **150 yeni `.png` kartını**, `Pamir_English_PWA/assets/cards/` klasörüne kopyalayın (mevcut 112 kartın yanına eklenecek, toplam **262 kart** olacaktır).

## 2. Tek Komutla Ses Üretimi ve Çevrimdışı Önbellek Güncellemesi
Antigravity IDE terminalinde (veya PowerShell'de) `Pamir_English_PWA` klasörünün içindeyken şu komutu çalıştırın:

```powershell
C:\Users\plvc\AppData\Local\Python\pythoncore-3.15-64\python.exe generate_audio.py
```

Bu betik otomatik olarak:
- `levels.js` içindeki **31 bölüm ve 233 sorunun** tüm soru (`audioKey`) ve genişletme (`recastAudioKey`) cümlelerini okur.
- Önceden ürettiğiniz ses dosyalarını **atlar**, yalnızca yeni eklenen bölümlerin ve genişletme cümlelerinin `.mp3` dosyalarını `assets/audio/` klasörüne üretir.
- İşlem bittiğinde `sw.js` dosyasını otomatik güncelleyerek tüm kart ve ses dosyalarını internetsiz kullanım önbelleğine ekler.

## 3. Antigravity IDE İçinde Kullanabileceğiniz Hazır Kısa Komutlar
İleride ufak bir değişiklik yapmak isterseniz Antigravity asistanına token harcatmadan şu kısa komutları verebilirsiniz:
- **Sadece yeni bir soru eklediğinizde:** *"levels.js dosyasına yeni soru ekledim, başka hiçbir dosyaya dokunma."*
- **Tarayıcıda test etmek için:** Antigravity'de **Live Server** (veya sağ tık > Open with Live Server) ile `index.html` dosyasını açın.
- **GitHub Pages güncellemesi için:** Terminalde `git add .`, `git commit -m "v2.0 tam surum"`, `git push` komutlarını çalıştırın.
