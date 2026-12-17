# Statly Public

Lokální přehled pro Google Analytics 4, YouTube, TikTok a Libsyn. Statly vytváří české textové reporty a export Business Review do CSV. Do exportu můžete připojit také Spotify for Creators a stránky LinkedIn a Facebook.

[Stáhnout verzi pro Windows 11 nebo macOS](https://github.com/xoolg/statly/releases/latest)

## Rozšíření pro Chrome

[Stáhnout Statly-Podcasts.zip](https://github.com/xoolg/statly/releases/download/v1.5.0/Statly-Podcasts.zip) · [Podrobný návod](Statly-Podcasts/README.md)

Jedno volitelné rozšíření načte Spotify i Libsyn. V Chromu na `chrome://extensions/` zapněte režim pro vývojáře, klikněte na **Načíst rozbalené** a zvolte složku `Statly-Podcasts` obsahující `manifest.json`. Vypněte původní samostatná rozšíření. Ve stejném profilu se přihlaste do obou služeb a obnovte Statly. V Libsyn vyberte svůj pořad. V **Business Review CSV → Spotify** jednou vložte adresu pořadu ze Spotify for Creators. Statly při náhledu uloží ID pořadu do místního úložiště prohlížeče.

## První spuštění

- **Windows 11 x64** · Spusťte `Statly-Windows-11.msi`. Na ploše a v nabídce Start přibude **Statly Public**. Součástí je Node.js. Pro ukončení klikněte pravým tlačítkem na ikonu u hodin a zvolte **Ukončit Statly**. Instalační soubor nemá podpis vydavatele.
- **macOS 12 a novější** · Nainstalujte [Node.js 24 LTS](https://nodejs.org/), rozbalte `Statly-macOS.zip` a ponechte složku `Statly Public Data` na trvalém místě. Přesuňte `Statly Public.app` do Aplikací. Při prvním spuštění vyberte rozbalenou složku `Statly Public Data`. Aplikace obsahuje verzi pro Intel i Apple Silicon. Má lokální podpis ad hoc bez notářského ověření Apple.

Statly se otevře ve výchozím prohlížeči na [localhost:3210](http://localhost:3210/). Instalace jsou samostatné. Připojení účtů a importy se mezi zařízeními nesynchronizují.

### Ukázka bez účtu

Při prvním spuštění bez rozšíření a připojených zdrojů uvidíte označení **Ukázková data**. Pro 30denní období se zobrazí následující smyšlené hodnoty.

| Zdroj | Hodnota |
| --- | ---: |
| Google Analytics · Web A | 12 000 návštěv |
| YouTube | 24 000 zhlédnutí |
| TikTok | 36 000 zhlédnutí |
| Libsyn | 3 000 stažení |

Ukázková data se nevkládají do Business Review. Po přidání prvního zdroje Statly zobrazí vlastní data. Přepínač vpravo nahoře umožní návrat k ukázce.

## Jak přidat data

V nabídce **Zdroje dat** vyberte účet nebo soubor. Přístup k API vyžaduje oprávnění dané platformy.

- **GA4 a YouTube** · V Google Cloud vytvořte webového klienta OAuth. Aktivujte Google Analytics Admin API, Google Analytics Data API, YouTube Data API v3 a YouTube Analytics API podle používaných služeb. Registrujte adresy `http://localhost:3210/auth/ga` a `http://localhost:3210/auth/yt`. Připojte každý účet zvlášť. Na kartě GA4 můžete přepínat weby.
- **TikTok** · Vložte denní `Overview.csv` z TikTok Studia. Pokud export neobsahuje rok, zkontrolujte rok posledního dne v náhledu. Pro webové připojení přes TikTok je třeba vlastní registrovaná adresa HTTPS. Display API uvádí dosavadní zhlédnutí videí podle data vydání.
- **Libsyn** · Rozšíření čte tabulku automaticky při aktualizaci přehledu a v náhledu CSV. Pro ruční import v režimu IAB zkopírujte tabulku Episode Totals se záhlavím. V přehledu stiskněte Ctrl + V nebo ⌘ V. Vyberte měsíc se všemi epizodami. Sloupec Total zahrnuje i stažení po skončení měsíce. Denní tabulku lze také vložit ve Zdrojích dat nebo předat přes volitelné [rozšíření pro Chrome](Statly-Podcasts), které načtete rozbalené v režimu pro vývojáře.
- **LinkedIn a Facebook** · V části Business Review zadejte krátký název stránky z adresy a připojte účet správce. LinkedIn vyžaduje přístup ke Community Management API a oprávnění `rw_organization_admin` a `r_organization_social`. Meta používá `pages_show_list` a `pages_read_engagement`. Můžete využít i vlastní platný token člena LinkedIn nebo token stránky Facebooku. Pokud platforma vyžaduje HTTPS nebo schválení aplikace, dokončete nastavení u poskytovatele.

## Reporty

Období zahrnuje oba krajní dny. Předvolby končí včera. Údaj „5/7 dní“ znamená, že součet vychází z pěti známých dnů. Chybějící den se nepočítá jako naměřená nula. Procentní srovnání vyžaduje úplné údaje.

V **Přehledu** otevřete **Business Review CSV**. Přiřaďte služby GA4 k obecným řádkům pro weby a aplikace. V části YouTube zadejte výrazy z názvů epizod oddělené čárkami. Výchozí výraz je `podcast`. Vyberte **Zobrazit náhled → Stáhnout CSV**.

| Buňky | Význam |
| --- | --- |
| B a C na řádcích webů | Relace a unikátní uživatelé za období |
| B24 a C24 | Nová veřejná videa odpovídající výrazům a stav odběratelů k poslednímu dni období v pacifickém čase |
| B25 a C25 | Počet dílů z Libsyn při shodném vydávání na Spotify a aktuální počet sledujících ve Spotify for Creators |
| B26–C27 | Vydané příspěvky v pražském čase a aktuální počty sledujících pro LinkedIn a Facebook |
| B32 | Vydané epizody z Libsyn. V ručním režimu bez seznamu dílů lze použít počet odpovídajících videí |
| B33 | Stažení IAB z Libsyn a zhlédnutí podcastových videí na YouTube za období. Součet vyžaduje oba zdroje |
| B34 a B35 | Zhlédnutí ostatních videí YouTube a denní zhlédnutí z TikTok Studia |

C24 využívá potvrzený stav odběratelů a denní změny podle YouTube Analytics. Bez potvrzeného stavu zobrazí odhad z přírůstků a úbytků od založení kanálu. Odhad se může od YouTube Studia lišit. Statly nepoužívá zaokrouhlený aktuální veřejný počet. YouTube může údaje dodávat se zpožděním. Sociální sítě mohou omezit dostupnou historii. Chybějící údaje zůstanou v exportu prázdné.

## Vývoj

Použijte Node.js 24 a npm. V kořeni repozitáře spusťte následující příkazy.

```sh
npm ci
npm test
npm start
```

Testy používají simulované odpovědi. Soubor `.env` je volitelný. Příklad obsahuje jen prázdná pole a výchozí místní nastavení. Další informace najdete v [návodu k sestavení aplikací](BUILD.md).

## Soukromí

Statly je určeno pro místní použití jedním uživatelem. Server ve výchozím nastavení naslouchá na adrese 127.0.0.1. Importované tabulky, historie a předvolby jsou uloženy v profilu prohlížeče. Přístupy k API jsou šifrované pomocí AES-256-GCM s klíčem v cookie prohlížeče. Soubory připojení jsou v `.sessions-public` nebo ve Windows v `%LOCALAPPDATA%\\StatlyPublic\\Sessions`.

Před sdílením reportu zkontrolujte jeho obsah. Do Git repozitáře nevkládejte exporty, přihlašovací údaje, soubory relací ani vlastní nastavení.
