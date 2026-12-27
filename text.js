'use strict';
const TEXT = {
  nl: {
    title: 'Tools van svgbml', head: 'Tools', other: 'English', about: 'Uitleg', close: 'Sluiten',
    find: 'Zoek een tool', hint: 'Bijvoorbeeld .ab1, trein of verslag', all: 'Alles', pinned: 'Vastgezet', results: 'Gevonden', groups: 'Soort tool',
    open: 'Openen', download: 'Downloaden', code: 'Code', codeMain: 'Bekijk op GitHub', demo: 'Voorbeeld',
    html: 'Bestand voor je browser', web: 'In de browser', on: 'Voor {s}', source: 'Op GitHub', missing: 'Nog geen download', version: 'versie {v}',
    pin: '{n} vastzetten', unpin: '{n} losmaken', none: 'Geen tool gevonden voor “{q}”.', noneIn: 'Geen tool gevonden voor “{q}” in {g}.', clear: 'Zoekopdracht wissen',
    count: (n) => (n === 1 ? '1 tool' : `${n} tools`), noText: 'Nog geen beschrijving.',
    offline: 'GitHub gaf geen antwoord. Nieuwe tools en versienummers kunnen ontbreken.', broken: 'De lijst met tools kon niet worden geladen. Controleer je verbinding en laad de pagina opnieuw.',
    file: 'Deze pagina werkt alleen op een website, niet als los bestand.', update: 'Bijwerken naar versie {v}',
    aboutList: [
      'Openen start een web-app. Downloaden haalt een programma op.',
      'Een bestand voor je browser is één .html-bestand. Download het en dubbelklik erop.',
      'Zoek op naam, onderwerp of bestandstype. Toets / springt naar het zoekveld en Enter opent het eerste resultaat.',
      'Zet een tool vast met de ster, dan staat hij bovenaan. Dat onthoudt alleen deze browser.',
      'Een nieuwe openbare repository verschijnt vanzelf bij Nieuw.',
      'De pagina vraagt aan GitHub welke tools en versies er zijn. Je zoektekst blijft in je browser.',
      'In de gel heeft elke tool een eigen baan. De bandjes zijn de letters van de naam, met de A bovenaan.',
    ],
    own: 'Portaal versie {v}',
  },
  en: {
    title: 'Tools by svgbml', head: 'Tools', other: 'Nederlands', about: 'About', close: 'Close',
    find: 'Find a tool', hint: 'For example .ab1, train or report', all: 'All', pinned: 'Pinned', results: 'Found', groups: 'Kind of tool',
    open: 'Open', download: 'Download', code: 'Code', codeMain: 'View on GitHub', demo: 'Demo',
    html: 'File for your browser', web: 'In the browser', on: 'For {s}', source: 'On GitHub', missing: 'No download yet', version: 'version {v}',
    pin: 'Pin {n}', unpin: 'Unpin {n}', none: 'No tool found for “{q}”.', noneIn: 'No tool found for “{q}” in {g}.', clear: 'Clear search',
    count: (n) => (n === 1 ? '1 tool' : `${n} tools`), noText: 'No description yet.',
    offline: 'GitHub did not answer. New tools and version numbers may be missing.', broken: 'The list of tools could not be loaded. Check your connection and reload the page.',
    file: 'This page only works on a website, not as a separate file.', update: 'Update to version {v}',
    aboutList: [
      'Open starts a web app. Download gets a program.',
      'A file for your browser is a single .html file. Download it and double-click it.',
      'Search by name, subject or file type. Press / to jump to the search field; Enter opens the first result.',
      'Pin a tool with the star to keep it at the top. Only this browser remembers that.',
      'A new public repository appears by itself under New.',
      'The page asks GitHub which tools and versions exist. What you type stays in your browser.',
      'In the gel every tool has its own lane. The bands are the letters of its name, with A at the top.',
    ],
    own: 'Portal version {v}',
  },
};
if (typeof module !== 'undefined') module.exports = { TEXT };
