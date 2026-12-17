# Statly Public – Spotify + Libsyn

Rozšíření 3.1 pro Chrome funguje s aplikací Statly Public od verze 1.5 na [localhost:3210](http://localhost:3210/). Každý uživatel si vybere vlastní pořad. Prohlížeč musí mít přístup k oběma službám.

## Instalace

1. Z [aktuálního vydání](https://github.com/xoolg/statly/releases/latest) stáhněte a rozbalte `Statly-Podcasts.zip`. Složku ponechte na trvalém místě. Pokud máte zdrojové soubory projektu, použijte přímo složku `Statly-Podcasts`.
2. V Chromu otevřete `chrome://extensions/`. Vypněte starší samostatná rozšíření Statly. Zapněte **Režim pro vývojáře** a vyberte **Načíst rozbalené**. Vyberte složku obsahující `manifest.json`.
3. Ve stejném profilu Chromu se přihlaste k [Libsyn](https://five.libsyn.com/show/stats) a [Spotify for Creators](https://creators.spotify.com/). V Libsyn vyberte správný pořad. Tabulka **Episode Totals** musí být v režimu **IAB**, bez filtru a od nejnovějšího dílu.
4. Spusťte Statly Public, obnovte stránku a přepněte na vlastní data. V **Business Review CSV → Spotify** vložte adresu domovské stránky pořadu ve tvaru `https://creators.spotify.com/home/show/…`. Použijte odkaz ze Spotify for Creators. Při prvním náhledu si Statly v prohlížeči uloží ID pořadu. Vymazáním pole a novým náhledem načítání Spotify vypnete.

## Použití

Přehled při aktualizaci načte z Libsyn počet dílů vydaných ve zvoleném období a součet jejich dosavadních stažení IAB. V **Business Review CSV** klikněte na **Zobrazit náhled**. Dočasné záložky ponechte na pozadí. Při čtení delšího období může rozšíření projít několik stránek.

- B25 vychází z předpokladu, že na Spotify vydáváte stejné díly ve stejných dnech jako v Libsyn. B32 uvádí počet vydaných dílů z Libsyn.
- C25 je současný počet sledujících ve Spotify for Creators i u historického období.
- B33 sečte sloupec Total u vybraných dílů a zhlédnutí podcastových videí na YouTube za období. Stažení Spotify již Libsyn zahrnuje.

Při chybě zkontrolujte přihlášení a oprávnění rozšíření. Chybějící údaje zůstanou prázdné. Ruční režim zapnete přes **Zdroje dat → Libsyn → Přejít na ruční import**. Původní přenos denní tabulky z Libsyn je dostupný po kliknutí na ikonu rozšíření na stránce Libsyn.

Rozšíření čte viditelný text ve stránkách poskytovatelů. Hesla ani přístupové tokeny se do Statly nezadávají. Při změnách webů může být nutné čtení upravit.
