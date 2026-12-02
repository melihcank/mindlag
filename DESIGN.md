---
name: MINDLAG
description: "Mor bir gece çatısında refleks ve hafıza parkuru."
colors:
  page: "#0c0913"
  panel: "#161120"
  edge: "#302541"
  ink: "#f5f0f9"
  muted: "#b0a5c2"
  acid: "#dbff55"
  jump: "#c39aff"
  slide: "#ff8bcf"
  dash: "#70ebeb"
  back: "#ffb35c"
typography:
  display:
    fontFamily: "Chakra Petch, Segoe UI, sans-serif"
    fontSize: "clamp(3.4rem, 9cqw, 6.5rem)"
    fontWeight: 700
    lineHeight: 0.92
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(2.15rem, 6cqw, 3.85rem)"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "-0.035em"
  body:
    fontFamily: "Segoe UI, system-ui, sans-serif"
    fontSize: "16px"
    lineHeight: 1.45
  label:
    fontFamily: "Segoe UI, system-ui, sans-serif"
    fontSize: "10px"
    fontWeight: 750
    letterSpacing: "0.14em"
  measure:
    fontFamily: "Cascadia Code, Consolas, monospace"
    fontWeight: 700
rounded:
  keycap: "4px"
  frame-detail: "6px"
  square-control: "8px"
spacing:
  compact: "7px"
  tight: "8px"
  control: "12px"
  frame: "16px"
components:
  button-primary:
    backgroundColor: "{colors.acid}"
    textColor: "#191327"
    rounded: "7px"
    padding: "9px 20px"
  button-primary-hover:
    backgroundColor: "#edff9d"
  button-icon:
    backgroundColor: "#181120"
    textColor: "{colors.muted}"
    rounded: "{rounded.square-control}"
    size: "38px"
  button-move:
    backgroundColor: "#15101f"
    rounded: "10px"
    padding: "10px 13px"
  keycap:
    backgroundColor: "#1f162b"
    textColor: "#e4d8f0"
    rounded: "{rounded.keycap}"
    padding: "1px 5px"
---

# Design System: MINDLAG

## Overview

**Creative North Star: "Gece vardiyasında endüstriyel çatı"**

Mor gece silüeti, metal çatı çizgileri ve asit yeşili koşucu sahnenin kimliğini kurar. Sakin üst skor şeridi ve koyu hamle düğmeleri dikkati parkurda tutar.

Canvas 2D pist, engeller ve koşucuyu çizer. Başlangıç, koşu mesajı ve durum ekranları sahnenin üzerinde HTML katmanları olarak yer alır. Klavye ve dokunma aynı hamle düğmelerini paylaşır.

**Key Characteristics**

- Yerel şehir görseli ve mor tonlarla katmanlanan arena
- İtalik, köşeli oyun adı ve sabit aralıklı sayaçlar
- Renk, silüet ve okla tanınan dört engel

## Colors

Asit yeşili ana eylemi, koşucuyu ve rekoru vurgular. Lavanta alçak duvarı, pembe sarkan bloğu, turkuaz geniş boşluğu, turuncu sallanan gülleyi tanımlar. Arena çiziminde bu dört ton parlak kontur ve koyu dolgu olarak kullanılır. Soluk lavanta etiketleri, kırık beyaz metni ve koyu mor kenar çizgileri HUD hiyerarşisini oluşturur.

**Hamle renkleri kuralı.** Her engelin rengi, ok yönü ve silüeti ilgili düğmenin simgesini ve adını destekler.

## Typography

Yerel Chakra Petch, açılış logosunda kalın italik (700) kullanılır. Durum başlıkları Segoe UI ile sıkı satır aralığına (1) ve ağır ağırlığa (900) sahiptir. Gövde metni Segoe UI ile okunur. Küçük HUD etiketleri büyük harf, sayaçlar ve tuşlar Cascadia Code ile sabit aralıklıdır.

## Layout

Arena ve dört hamle düğmesi ortalanmış bir gövdeyi paylaşır (en çok 1180 px). HUD üstte skor, kombo ve hızı tek sıra halinde gösterir. Hamle düğmeleri arenanın altında dört eşit sütunda kalır. Dar ekranda (505 px ve altı) simge, hamle adı ve engel adı dikey dizilir, klavye ipuçları gizlenir. Kısa yatay ekranda (510 px yüksekliğe kadar) arena, üst şerit ve düğme yükseklikleri sıkışır.

## Elevation & Depth

Yerel şehir görselinin üzerine mor gradyanlar gelir. Ön plandaki metal pist ince ışık çizgileri ve koyulaşan bir yüzle derinlik kazanır. Açılış logosu ve ana düğme yumuşak gölgeyle ayrışır. Duraklama ve sonuç ekranlarında yarı saydam koyu perde arka planı geri çeker.

## Shapes

Arenanın ince köşe işaretleri ve çatı çizgileri köşeli bir çerçeve kurar. Engeller yuvarlak köşeli alçak duvar, askılı blok ve rayı bölen geniş boşluk ve zincire asılı dikenli gülle biçimindedir. Robot ve engeller aynı çizgi dilini kullanır: 3,2 birim parlak kontur, koyu iç, yuvarlak köşe ve ince koyu dış hat. Kontroller ölçülü yuvarlatılır. Tuş işaretleri daha dar köşelerini (4 px) korur.

## Components

- **Ana düğme.** Asit yeşili zemin, koyu yazı ve dolu simgeyle koşuyu başlatır, sürdürür veya yineler. İşaretçi üzerinde hafif yükselir, basınca aşağı iner.
- **Simge düğmesi.** İnce kenarlı karede çizgi simge kullanır. Ses, yardım ve duraklatma düğmelerinde simgenin erişilebilir adı bulunur. İşaretçi veya basılı durum zemin ve kenarı aydınlatır.
- **Hamle düğmesi.** Renkli simge zeminini hamle adı, engel adı ve geniş ekranda tuş işareti tamamlar. Üzerine gelindiğinde ve hamle girdisi alındığında kenar ilgili renge yaklaşır.
- **Koşu mesajı.** Üstte yalnızca ilk engel açıklaması ve doğru hamle puanı görünür. Sıradaki engelde işaret, yazı veya süre çubuğu gösterilmez.
- **Hareket azaltma.** Sistem tercihi CSS geçişlerini, atmosfer parçacıklarının kaymasını ve koşucunun izini kapatır. Hamle, çarpışma sinyalleri çalışmaya devam eder.

## Do's and Don'ts

- **Do** Klavye odağını koyu zemin üzerinde yeşil çizgiyle göster.
- **Do** Dört engelin anlamını şekil, ok ve düğme metniyle destekle.
- **Don't** Aktif uyarıda hatırlanması gereken hamlenin adını gösterme.
