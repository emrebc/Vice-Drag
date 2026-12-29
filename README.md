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
| Sesi aç veya kapat | M |
| Sonraki parça | N |

Dokunmatik ekranda bir parmağınla gazı basılı tutarken diğeriyle yön verebilirsin. Garajda aracı sürükleyerek farklı açılardan inceleyebilirsin.

## Yerel kurulum

Donanım hızlandırması açık, WebGPU destekli bir tarayıcı ve Node.js 22.18 veya üzeri gerekir. İlk açılışta araçlar ve yol yüklenirken bağlantı hızına göre biraz bekleyebilirsin.

```sh
npm ci
npm run dev
```

[Oyunu yerelde aç](http://127.0.0.1:5281/). Testler için `npm test`, üretim paketi için `npm run build`, paketi yerelde denemek için `npm run preview` çalıştır.
