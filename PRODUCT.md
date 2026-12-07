# MINDLAG

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Prototip için seçilen uygulama biçimi bağımlılıksız HTML, CSS, JavaScript ve Canvas 2D. Arayüz Türkçe, kontroller klavye ve dokunmatik ekran için erişilebilir.

## Product Purpose

Ana görünüm, 90'lardan kalma hayali ve donan bir bilgisayar masaüstüdür (desktop.js, desktop.css). Neon şehir görünümü ?tema=sehir ile açılır. MINDLAG refleks, kısa süreli hafıza ve içgüdü kontrolüne dayanan bir 2D parkur oyunudur. Karakter kendiliğinden koşar. Oyuncu gördüğü engeli hafızasına alır ve bir önceki engelin gerektirdiği hamleyi yapar.

## Capabilities and Constraints

Yukarı üstünden, aşağı altından, sağ içinden geçmek, sol geri çekilmek demektir: boşluk zıplamayı, sarkan engel kaymayı, çatlak duvar kırıp geçmeyi, sallanan engel geri sıçramayı temsil eder. Doğru hamle mevcut engeli dönüştürür. Sonsuz parkur rastgele engeller üretir ve hızlanır. Tek kişilik koşu beş moddan biridir: birli, ikili, üçlü, dörtlü ve beşli engeller. Ana menüde Start run’a basınca mod listesi açılır; başta yalnızca birli açıktır. Birlide 450, ikilide 550, üçlüde 650, dörtlüde 750 puanı geçen bir sonraki modu açar (hatasız seride her modda yaklaşık 100 grup); her modun rekoru ayrıdır. Çoklu engelde önceki engelin hamleleri aynı sırayla istenir. Oyuncunun üç hakkı vardır; hak kaybında sıradaki engel otomatik geçilir. Art arda 5 başarılı grup (birlide 5 engel, ikilide 5 çift vb.) bir hak geri verir; en çok 3 hak olabilir. Her doğru hamle bir puandır, seriler ek puan getirir. Skor, seri, yerel rekor ve hızlı yeniden başlatma ilk prototipin parçasıdır. Oyunun tüm arayüzü ve anlatımı CrazyGames için İngilizcedir. Ana menüdeki 2 kişilik modda tek monitör yatay olarak ikiye bölünür; iki oyuncuya aynı tohumdan aynı engeller gelir, alttaki ok tuşlarıyla, üstteki WASD ile oynar ve hakları biten oyuncunun yarısı kapanır. 2 kişilik oyunda da önce açık modlardan biri seçilir; iki oyuncudan biri modun eşiğini geçerse sonraki mod hem tek kişilik hem 2 kişilik oyun için açılır. Kilitler ortaktır; 2 kişilik oyun rekor güncellemez. İki önceki engel, sahte engeller ve değişken kurallar sonraki sürümler için değerlendirilebilir.
