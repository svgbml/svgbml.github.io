# Toolportaal

Eén pagina om al mijn tools te vinden en te openen: **[svgbml.github.io](https://svgbml.github.io/)**

Zoek op naam, onderwerp of bestandstype. Typ bijvoorbeeld `.ab1` en je ziet welke tools dat bestand openen.

*English: one page to find and open all my tools. Search by name, subject or file type. The page has an English button.*

![Het portaal met een gel waarin elke tool een baan heeft, een zoekveld en de lijst met tools](docs/portaal.png)

## Wat het kan

- Zoeken in het Nederlands en Engels, en kiezen per soort
- Web-apps openen, en van de andere tools de nieuwste versie downloaden
- Tools vastzetten, zodat ze bovenaan staan
- Nieuwe openbare repositories vanzelf laten zien
- *Verzamelingen*: tools die bij elkaar horen, zoals alles voor een DNA-practicum in de volgorde van het lab. Elke verzameling heeft een eigen adres, bijvoorbeeld [svgbml.github.io/#verzameling-dna](https://svgbml.github.io/#verzameling-dna)
- *Wat is nieuw*: van elke tool de laatste versie met datum en toelichting, de nieuwste bovenaan. Een getal in het menu telt wat er sinds je vorige bezoek bij is gekomen
- *Voortgang*: je resultaten uit alle oefentools op één pagina, met de onderdelen waar het het vaakst misging
- Zichzelf bijwerken: is er een nieuwe versie van de pagina, dan verschijnt er een knop

In de gel heeft elke tool een baan. De bandjes zijn de letters van de naam, met de A bovenaan. Klik op een baan om naar de tool te gaan.

## Een tool toevoegen

Een nieuwe openbare repository komt vanzelf bij *Net toegevoegd*, met de beschrijving die op GitHub staat. Geef de repository het topic `lab`, `study`, `daily`, `games` of `build` en hij komt direct in die groep.

Voor teksten in twee talen en eigen zoekwoorden zet je de tool in [`tools.json`](tools.json):

```json
{ "repo": "rain-window", "name": { "nl": "Regenvenster", "en": "Rain Window" }, "group": "daily", "release": "html", "file": "Rain-Window.html",
  "nl": "Kiest het droogste moment om te vertrekken.", "en": "Picks the driest time to leave.", "words": "weer weather regen" }
```

| Veld | Betekenis |
| --- | --- |
| `repo` | naam van de repository |
| `name`, `nl`, `en` | naam en beschrijving; de naam mag ook één tekst zijn |
| `group` | een `id` uit `groups` |
| `web` | adres van de web-app, als die er is |
| `release` | wat er bij *Releases* staat: `html` voor één bestand voor de browser, anders bijvoorbeeld `Windows` of `Android` |
| `file` | naam van dat bestand, als die bij elke versie gelijk blijft. De knop haalt dan altijd de nieuwste versie op |
| `demo` | adres van een voorbeeld |
| `progress` | `true`: deze oefentool kan zijn resultaten naar *Voortgang* sturen |
| `words` | extra zoekwoorden en bestandstypen |
| `wait` | `true`: pas tonen als de repository openbaar is |

In `hide` staan repositories die niet in de lijst horen.

## Een verzameling maken

De verzamelingen staan in [`collections.json`](collections.json):

```json
{ "id": "dna", "nl": "DNA-practicum", "en": "DNA practical",
  "textNl": "Van PCR-mix tot sequentie, in de volgorde van het lab.", "textEn": "From PCR mix to sequence, in the order of the lab.",
  "tools": [ { "repo": "labkit_public", "nl": "PCR-mix, primers en agarosegel berekenen", "en": "Calculate PCR mix, primers and agarose gel" } ] }
```

`tools` bepaalt de volgorde. De tekst per tool is waar je hem in deze verzameling voor gebruikt, en mag weg. Een tool mag in meer verzamelingen staan, maar moet wel in `tools.json` staan.

Met `"match": { "group": "study", "word": "forensisch" }` komen tools uit die groep met dat woord in `words` er vanzelf achteraan. Verander een `id` liever niet, want hij staat in het adres.

## Wat is nieuw

De workflow [`news.yml`](.github/workflows/news.yml) haalt elke drie uur de laatste release van elke openbare repository op en zet die op de branch `news`. Direct verversen kan bij *Actions → What is new → Run workflow*.

De toelichting komt uit de tekst bij de release; installatiestappen en controlegetallen blijven weg. Een release met alleen de automatische tekst van GitHub krijgt *Geen toelichting bij deze versie*. Schrijf er dus een paar regels bij. Tools zonder releases staan onderaan genoemd.

## Voortgang van de oefentools

De oefentools zijn losse bestanden en kunnen niet bij de opslag van deze pagina. Daarom opent een tool een link met de totalen erin: `https://svgbml.github.io/#voortgang=<code>`. Wat achter `#` staat, blijft in de browser en gaat niet naar een server ([RFC 9110, 4.2.5](https://www.rfc-editor.org/rfc/rfc9110.html#section-4.2.5)). De pagina bewaart de resultaten alleen in deze browser.

![Voortgang: de onderdelen die het vaakst misgingen, en de resultaten per tool](docs/voortgang.png)

De code is base64url van deze JSON:

```json
{ "v": 1, "t": "glass-fracture-practice", "k": "n", "p": [["Volgorde van inslagen", "Order of impacts", 6, 14]] }
```

`t` is de repository, `k` is `n` voor vragen of `p` voor punten (beste score per zaak), en elke rij in `p` is een onderdeel: naam in het Nederlands, naam in het Engels, goed, totaal. Een tool stuurt altijd alles sinds zijn resultaten voor het laatst zijn gewist. Nog een keer sturen telt dus niets dubbel. Zijn het er minder dan de vorige keer, dan zijn de resultaten in de tool gewist en telt alles als nieuw. Heb je na het wissen al meer geoefend dan ervoor, dan merkt de pagina dat niet.

De datum is de dag van sturen, niet de dag van oefenen. Zet `"progress": true` bij de tool in `tools.json` zodra hij de link heeft.

## Verbinding met internet

De pagina vraagt aan `api.github.com` welke openbare repositories er zijn, hoogstens één keer per uur. Alleen voor tools zonder `file` vraagt hij ook naar de nieuwste versie. De lijst met nieuwe versies komt van `raw.githubusercontent.com`. Je zoektekst blijft in je browser. GitHub staat zonder account [60 verzoeken per uur per internetadres](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) toe. Is dat op, dan werkt de lijst gewoon, maar kunnen nieuwe tools en versienummers ontbreken.

## Voor ontwikkelaars

Gewone HTML, CSS en JavaScript, zonder build: het is een webpagina die GitHub Pages rechtstreeks kan tonen. `portal.js` maakt de lijst en zoekt, `app.js` is de interface, `text.js` bevat de teksten, `progress.js` leest en telt de resultaten van de oefentools, en `news.js` verzamelt de releases.

```
node --test             # tests, ook of tools.json en collections.json kloppen
node check-browser.js   # de pagina in een echte browser (vraagt Playwright)
```

Getest in Chromium, ook op telefoonformaat. Niet getest in Firefox of Safari.

Nieuwe versie van de pagina: verhoog `VERSION` in `app.js` en het nummer in `version.json`. Voor een wijziging in `tools.json` of `collections.json` is dat niet nodig.

Het lettertype is [Bricolage Grotesque](https://github.com/ateliertriay/bricolage), onder de [SIL Open Font License](bricolage-LICENSE.txt).
