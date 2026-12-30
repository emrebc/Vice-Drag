# Vice Drag

[Oyunu oyna](https://vicedrag.emrebc.com/)

Beş şeritli sahil yolunda trafiğin arasından geç, seri yap ve kendi rekorunu kır. Garajdaki 15 otomobilden birini seç, boyasını ve alt neonlarını ayarla. **Gazla** düğmesiyle yola çık.

## Nasıl puan kazanılır?

Bir aracı yakından geçtikten sonra dört saniye içinde bir araç daha geç. Sağdan ve soldan geçişleri sırayla yaparsan ek puan alırsın. Seri çarpanı sekize kadar çıkar. Yakın geçişlerle nitro dolar. Bariyere çarpmak seriyi bitirir, trafikte üçüncü çarpışmada sürüş sona erer.

## Kontroller

| Hareket | Tuş |
| --- | --- |
| Başlat veya onayla | Enter |
| Gaz ve fren | W ve S veya ↑ ve ↓ |
| Direksiyon | A ve D veya ← ve → |
| Nitro | Shift |
| Kamera değiştir | C |
| Duraklat veya devam et | Esc veya P |
| Tam ekrandan çık | Yarım saniye içinde iki kez Esc |
| Sesi aç veya kapat | M |
| Menüde veya sürüşte sonraki parça | N |
| Son çarpışma anında hemen tekrar oyna | Enter veya Boşluk |
| Bitiş efektini geç ve sonuçları gör | Esc |

Garajdaki **Boya türü** bölümünden 15 aracın her biri için Parlak, Metalik, Sedefli, Mat veya Krom seçebilirsin. Gövde rengi, boya türü ve alt neon her araç için ayrı saklanır. Nitroda arka ışık izi stopların biçimini izler. Gaz vermek tek başına iz oluşturmaz.

Sağ üstteki düğmeden veya Ayarlar’daki Tam ekran kutusundan tam ekrana geçebilirsin. Sürüşte ilk Esc oyunu duraklatır. Yarım saniye içinde ikinci kez basarsan oyun duraklatılmış halde pencereye döner. Chrome klavye izni isterse çift Esc için izin ver. İzin verilmezse tarayıcı ilk Esc ile tam ekrandan çıkabilir. Bu durumda tam ekranda duraklatmak için P kullan.

Dokunmatik ekranda bir parmağınla gazı basılı tutarken diğeriyle yön verebilirsin. Garajda aracı sürükleyerek farklı açılardan inceleyebilirsin.

## Sürüş ve ses

Şehirden çıktıktan sonra iki viraj ve üst geçit gelir. Pelican Bay Bridge boyunca iki rampa ve sudan 21,2 metre yüksekteki orta açıklık üzerinden 1.920 metre ilerleyip karşı kıyıdan şehre girersin. Kamera köprü boyunca araçla aynı mesafeyi korur. Köprü bitiminden 38 metre sonra solda ışıklı şehir giriş tabelası görünür. Yol 5.376 metrede bir kesintisiz tekrarlanır.

İlk açılışta motor ve efektler, menü müziği ve sürüş radyosu %100 seviyesindedir. Değişikliklerin bu tarayıcıda saklanır. Vice FM menüde, garajda ve sürüşte aynı yedi parçayı karışık sırayla çalar. Ekran değiştirince müzik kesilmez. Menü ve sürüş için ses seviyelerini ayrı ayarlayabilirsin. İlk harekette ve her parça değişiminde şarkı adı ekranın üstünde kısa süre görünür.

## Mac’te açılış müziği

`Vice Drag.command` oyunu kendi Chrome profiliyle açar. Menü müziği otomatik başlar. Kayıtlar ve tercihler bu profilde saklanır. Normal Chrome’daki eski kayıtlarına ulaşmak için aynı yerel adresi normal sekmede açabilir ya da Terminal’de `"./Vice Drag.command" --browser` çalıştırabilirsin. Tarayıcı otomatik oynatmayı engellerse müziği başlatmak için menüde Boşluk tuşuna bas veya ekrana dokun.

## Yerel kurulum

Donanım hızlandırması açık, WebGPU destekli bir tarayıcı ve Node.js 22.18 veya üzeri gerekir. İlk açılışta araçlar ve yol yüklenirken bağlantı hızına göre biraz bekleyebilirsin.

```sh
npm ci
npm run dev
```

[Oyunu yerelde aç](http://127.0.0.1:5281/). Testler için `npm test`, üretim paketi için `npm run build`, paketi yerelde denemek için `npm run preview` çalıştır.


`npm run dev` açıkken `node tools/qa-autoplay.mjs` ile Chrome’da iki ses politikasını, `node tools/qa-station.mjs` ile ortak listeyi, `node tools/qa-fullscreen.mjs` ile tam ekran ve Esc davranışını kontrol edebilirsin. `node tools/qa-custom.mjs` garajdaki 15 aracı, `node tools/qa-bypass.mjs 3264 4240 5170 5180h 5184` köprü girişini ve iki sürüş kamerasını sınar. Tabela modelini `node tools/road/build.mjs welcome`, yüzey kodlarını `npx raysynapse shaders` üretir.

### Boya ve nitro izleri

`node tools/qa-coatings.mjs` tüm araçlarda beş boya türünü, kayıtlı tercihleri ve garajın farklı ekran boyutlarındaki yerleşimini kontrol eder. Üretim paketini denemek için çalışan önizleme adresini son argüman olarak ver.

`TURN=garage FINISH=0,1,2,3,4 node tools/qa-lacquer.mjs rear` her boya türünün garaj görüntüsünü alır. `CARS=r34,porsche,cheetah` ile araçları sınırlayabilirsin.

Stop geometrisi veya LED deseni değiştiğinde `node tools/cars/trails.mjs` ile ışık izlerini yeniden üret. Bu araç, LED çizgilerini aracın cam yüzeyine yerleştirip koordinatları milimetre cinsinden `src/tailContours.ts` dosyasına yazar. Three.js ve Chrome yalnızca model hazırlama ve test için kullanılır. Oyunda izleri RaySynapse çizer.

`TURN=fleet node tools/qa-streaks.mjs` her aracı düz sürüşte, şerit değiştirirken, kaput kamerasında ve yakın planda kontrol eder. İzleri kapatarak ışık kaynaklarının gerçek stoplara uzaklığını piksel cinsinden ölçer. Fotoğraflar ve ölçümler `.local/rolling/fleet/` altında tutulur.
