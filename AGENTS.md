# Vice Drag

Her göreve [RaySynapse](https://github.com/georgevibing/raysynapse) referansıyla başla. Önce kurulu sürümün `node_modules/raysynapse/AGENTS.md` ve `docs/guide.md` belgelerinde ilgili bölümü bul. Sahne, kamera veya malzeme işinde `docs/look.md` ile başla. Kullanacağın işlevin parametrelerini `docs/settings` veya `dist/*.d.ts` dosyalarında doğrula. `npx raysynapse docs "arama terimi"` bu sürümde arama yapar.

Oyunda RaySynapse WebGPU ve aynı sürümün modüllerini kullan. Tarayıcıya giden kod ile çevrimdışı GLB üretimini ayrı tut. Kaynaklar `src` ve `tools` altında. Vite, `public/engine` klasörünü kurulu paketten oluşturur.

Görsel değişiklikte aynı noktayı, aynı araç ve kamerayla çekip karşılaştır. Geometri ve çizim maliyetini ayrı ölç. Oynanışta `npm test`, dağıtımda `npm run build` çalıştır. Ekran ve performans testleri README içinde. Gözlenen sorun, yapılan değişiklik ve tekrar ölçümü raporda ayrı yaz.
