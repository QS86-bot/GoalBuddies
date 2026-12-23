/**
 * De service worker van GoalBuddies: pushmeldingen (QS8-114) en de app-schil
 * (QS8-916).
 *
 * ⚠️ Dit bestand valt buiten typecheck, lint en de bundler: het staat in
 *    `public/` en wordt naar `dist/` gekopieerd. Gewoon JavaScript dus, geen
 *    TypeScript en geen imports. `scripts/sw-lijst.mjs` vervangt bij de export
 *    precies één ding: de plaatshouder in `const BOUW` hieronder.
 *
 * ⚠️ **Domeinregel 7.** De push-helft toont uitsluitend wat er in de payload
 *    zit en haalt nóóit iets op. Een melding is een kopie die de autorisatie
 *    overleeft waaronder hij gemaakt is; hier wordt niets aangevuld.
 *
 * ⚠️ Geen emoji in de tekst (CLAUDE.md, 22-08). De payload komt uit
 *    `regels.ts` en die bevat er geen.
 *
 * ── De app-schil (QS8-916) ──────────────────────────────────────────────────
 *
 * Besluit van Quinten (14-12-2026): **de schil wel, de gegevens nooit.** Uitleg
 * in `docs/decisions/2026-12-14-de-app-schil-wel-de-gegevens-nooit.md`.
 *
 *   - install: haalt `/sw-lijst.json` op en installeert ALLEEN als
 *     `lijst.bouw === BOUW`. Een halve upload (nieuwe worker, oude lijst of
 *     andersom) installeert dus niet, en de vorige worker blijft. Elk bestand
 *     uit de lijst behalve een afbeelding wordt op zijn SHA-256 getoetst vóór
 *     het de cache in gaat: een captive portal, een SPA-terugval die HTML geeft
 *     voor een bestand dat er niet is, of een bestand van een andere bouw komt
 *     er nooit in.
 *   - ⚠️ **Een afbeelding wordt op type en grootte getoetst, niet op zijn som**
 *     (QS8-1003): de CDN van Hostinger codeert elke PNG opnieuw, en met de som
 *     installeerde de schil bij niemand. Uitleg in
 *     `docs/decisions/2026-12-23-een-afbeelding-in-de-schil-heeft-geen-som.md`.
 *   - ⚠️ **ER WORDT ALLEEN BIJ DE INSTALLATIE IN DE CACHE GESCHREVEN**, en alleen
 *     wat in de lijst staat. De lijst komt uit `dist/` en noemt alleen
 *     statische bestanden (`schilBestand()` in `scripts/sw-lijst.mjs`). Een
 *     antwoord van het netwerk tijdens het gebruik wordt nooit bewaard: zo kan
 *     een Supabase-antwoord, een token of een pagina met een `?code=` in het
 *     adres er per constructie niet in. `tests/pwa/sw-schil.test.ts` toetst dat.
 *   - activate: de vorige complete cache blijft staan (een tabblad dat nog de
 *     vorige bouw draait, haalt zijn bestanden daar), alles daarvóór gaat weg.
 *     Dan `clients.claim()`.
 *   - fetch, alleen GET, alleen dezelfde origin, alleen zonder `Authorization`,
 *     en nooit een pad van Supabase (`/auth/`, `/rest/`, …). Al het andere wordt
 *     niet onderschept: de browser doet het verzoek zoals zonder worker.
 *       - een navigatie gaat netwerk eerst. Zonder netwerk, bij een 5xx of na
 *         NAVIGATIE_GRENS_MS zonder antwoord komt de bewaarde HTML.
 *       - een bestand uit de schil (`magUitCache()`) zonder querystring komt
 *         uit de cache, en anders van het netwerk, zonder te bewaren.
 *
 * ⚠️ **DE NOODSCHAKELAAR:** `const NOODSCHAKELAAR = true;` hieronder (zie
 *    `docs/DEPLOY.md`, *De app-schil offline*). Dan wist de worker zijn caches en onderschept hij
 *    niets meer. Hij schrijft zich **niet** uit, anders dan in de Status
 *    Tracker: deze registratie draagt ook het pushabonnement, en uitschrijven
 *    zou bij iedereen de meldingen uitzetten.
 */

/* global clients */

const NOODSCHAKELAAR = false;
const BOUW = '__GB_BOUW__';
const VOORVOEGSEL = 'gb-schil-';
const CACHE = VOORVOEGSEL + BOUW;
const LIJST = '/sw-lijst.json';
const NAVIGATIE_GRENS_MS = 5000;
/** De grootste afbeelding die de schil bewaart. Gelijk aan `BEELD_GRENS` in `scripts/sw-lijst.mjs`. */
const BEELD_GRENS = 1048576;

/**
 * Paden die de worker nooit onderschept, ook niet als ze op deze host staan.
 * Supabase staat op een eigen host en valt al buiten "dezelfde origin"; dit is
 * de tweede grendel voor een proxy of een zelf gehoste Supabase.
 */
const NOOIT = ['/auth/', '/rest/', '/storage/', '/functions/', '/realtime/', '/graphql/'];

/**
 * Wat uit de cache mag komen. Dezelfde regel als `schilBestand()` in
 * `scripts/sw-lijst.mjs`; `tests/pwa/sw-schil.test.ts` legt ze naast elkaar.
 */
function magUitCache(pad) {
  if (/\.map$/i.test(pad)) return false;
  if (/^\/_expo\/static\/.+\.(js|css)$/i.test(pad)) return true;
  if (/^\/assets\/.+\.(ttf|otf|woff2?|png|jpe?g|svg|webp|gif|ico)$/i.test(pad)) return true;
  return /^\/(favicon\.png|apple-touch-icon\.png|icon-192\.png|icon-512\.png|icon-512-maskable\.png|badge-72\.png|manifest\.json)$/.test(pad);
}

/** Een schilbestand dat de CDN mag hercoderen. Gelijk aan `isBeeld()` in `scripts/sw-lijst.mjs`. */
function isBeeld(pad) {
  return magUitCache(pad) && /\.(png|jpe?g|svg|webp|gif|ico)$/i.test(pad);
}

/** Mag dit antwoord als afbeelding de cache in? Gelijk aan `beeldKlopt()` in `scripts/sw-lijst.mjs`. */
function beeldKlopt(type, grootte) {
  return /^image\//i.test(type || '') && grootte > 0 && grootte <= BEELD_GRENS;
}

function isHtml(pad) {
  return /\.html$/i.test(pad);
}

function nooitOnderscheppen(pad) {
  let laag = pad.toLowerCase();
  for (let i = 0; i < NOOIT.length; i++) {
    if (laag.indexOf(NOOIT[i]) === 0 || laag === NOOIT[i].slice(0, -1)) return true;
  }
  return false;
}

function lijstGeldig(lijst) {
  if (!lijst || lijst.versie !== 1 || lijst.bouw !== BOUW) return false;
  if (!Array.isArray(lijst.bestanden) || lijst.bestanden.indexOf('/index.html') === -1) return false;
  if (!lijst.sommen || typeof lijst.sommen !== 'object') return false;
  for (let i = 0; i < lijst.bestanden.length; i++) {
    let p = lijst.bestanden[i];
    // Alleen een pad op deze host, nooit een adres, nooit `//` of `\`, en nooit onder een Supabase-pad
    // (security-review QS8-916, L2): `isHtml()` alleen liet `https://x/rest/v1/a.html` door.
    if (typeof p !== 'string' || !/^\/[^/\\]/.test(p) || nooitOnderscheppen(p)) return false;
    // En alleen zoals de browser het opvraagt (QS8-1003): `/assets/../index.html#.png` lijkt een afbeelding en is
    // de startpagina, en zou zo zonder somtoets als pagina in de cache komen.
    if (new URL(p, self.location.origin).pathname !== p) return false;
    if (!(isHtml(p) || magUitCache(p))) return false;
    if (!/^[0-9a-f]{64}$/.test(String(lijst.sommen[p]))) return false;
  }
  return true;
}

function hex(buffer) {
  let bytes = new Uint8Array(buffer);
  let uit = '';
  for (let i = 0; i < bytes.length; i++) uit += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
  return uit;
}

function somKlopt(antwoord, som) {
  return antwoord
    .clone()
    .arrayBuffer()
    .then(function (inhoud) {
      return crypto.subtle.digest('SHA-256', inhoud);
    })
    .then(function (d) {
      return hex(d) === som;
    });
}

/** De toets vóór het bewaren: een afbeelding op type en werkelijke grootte, al het andere op zijn som. */
function inhoudKlopt(antwoord, pad, som) {
  if (!isBeeld(pad)) return somKlopt(antwoord, som);
  return antwoord
    .clone()
    .arrayBuffer()
    .then(function (inhoud) {
      return beeldKlopt(antwoord.headers.get('content-type'), inhoud.byteLength);
    });
}

/** Een omleiding is hier altijd fout: een juiste uitrol serveert het bestand rechtstreeks. */
function haal(pad) {
  return fetch(new Request(pad, { cache: 'no-cache', redirect: 'error', credentials: 'same-origin' }));
}

function schilCaches() {
  return caches.keys().then(function (namen) {
    return namen.filter(function (n) {
      return n.indexOf(VOORVOEGSEL) === 0;
    });
  });
}

/** Een bestand met deze som uit een oudere cache: een bouw verandert meestal maar een paar bestanden. */
function uitOudereCache(pad, som) {
  return schilCaches().then(function (namen) {
    return namen
      .filter(function (n) {
        return n !== CACHE;
      })
      .reduce(function (keten, naam) {
        return keten.then(function (gevonden) {
          if (gevonden) return gevonden;
          return caches.match(pad, { cacheName: naam }).then(function (r) {
            if (!r) return undefined;
            return somKlopt(r, som).then(function (goed) {
              return goed ? r : undefined;
            });
          });
        });
      }, Promise.resolve(undefined));
  });
}

function bewaar(cache, pad, som) {
  // Een hercodeerde afbeelding heeft een andere som en komt dus nooit uit een oudere cache, maar altijd van het netwerk.
  return uitOudereCache(pad, som).then(function (oud) {
    if (oud) return cache.put(pad, oud);
    return haal(pad).then(function (r) {
      if (!r.ok || r.status !== 200 || r.type !== 'basic') throw new Error(pad + ': HTTP ' + r.status);
      let html = /text\/html/i.test(r.headers.get('content-type') || '');
      if (isHtml(pad) !== html) throw new Error(pad + ': wrong file type (missing on the server?)');
      return inhoudKlopt(r, pad, som).then(function (goed) {
        if (!goed) throw new Error(pad + ': content does not match this build (partial upload?)');
        return cache.put(pad, r);
      });
    });
  });
}

/**
 * Mislukt één bestand, dan mislukt de installatie en blijft de vorige worker
 * met zijn cache staan. De halve cache van deze poging wordt weggehaald.
 */
function installeer() {
  return haal(LIJST).then(function (r) {
    if (!r.ok) throw new Error('sw-lijst.json: HTTP ' + r.status);
    return r
      .clone()
      .json()
      .then(function (lijst) {
        if (!lijstGeldig(lijst)) throw new Error('sw-lijst.json does not belong to this worker');
        return caches.open(CACHE).then(function (cache) {
          return Promise.all(
            lijst.bestanden.map(function (pad) {
              return bewaar(cache, pad, lijst.sommen[pad]);
            }),
          ).then(function () {
            // Als laatste: een cache met de lijst erin is compleet.
            return cache.put(LIJST, r);
          });
        });
      })
      .catch(function (fout) {
        return caches.delete(CACHE).then(function () {
          throw fout;
        });
      });
  });
}

/**
 * De eigen cache blijft, plus de nieuwste andere complete cache (die van de
 * vorige bouw). Wat daarvoor stond en elke halve cache gaat weg.
 */
function ruimOp() {
  return schilCaches().then(function (namen) {
    let anderen = namen.filter(function (n) {
      return n !== CACHE;
    });
    return Promise.all(
      anderen.map(function (n) {
        return caches.match(LIJST, { cacheName: n }).then(function (r) {
          return { naam: n, compleet: !!r };
        });
      }),
    ).then(function (staat) {
      let compleet = staat.filter(function (x) {
        return x.compleet;
      });
      // `caches.keys()` geeft de namen in volgorde van aanmaken: de laatste complete is de vorige bouw.
      let bewaren = compleet.length > 0 ? compleet[compleet.length - 1].naam : null;
      return Promise.all(
        staat
          .filter(function (x) {
            return x.naam !== bewaren;
          })
          .map(function (x) {
            return caches.delete(x.naam);
          }),
      );
    });
  });
}

/** Eerst de eigen cache, dan de andere (nieuwste eerst). */
function uitCache(pad) {
  return schilCaches().then(function (namen) {
    let volgorde = [CACHE].concat(
      namen
        .filter(function (n) {
          return n !== CACHE;
        })
        .reverse(),
    );
    return volgorde.reduce(function (keten, naam) {
      return keten.then(function (gevonden) {
        return gevonden || caches.match(pad, { cacheName: naam });
      });
    }, Promise.resolve(undefined));
  });
}

/**
 * De bewaarde HTML voor dit pad: de eigen pagina als die er is (`/doelen` →
 * `/doelen.html`), anders `/index.html`. Die laatste is genoeg voor elke route,
 * ook een dynamische: de prerender tekent alleen de achtergrond (QS8-740), en
 * de router leest het adres.
 */
function bewaardeHtml(pad) {
  let schoon = pad.replace(/\/+$/, '');
  let kandidaten = schoon === '' ? ['/index.html'] : [schoon + '.html', schoon + '/index.html', '/index.html'];
  return kandidaten.reduce(function (keten, k) {
    return keten.then(function (gevonden) {
      return gevonden || caches.match(k, { cacheName: CACHE });
    });
  }, Promise.resolve(undefined));
}

/**
 * Netwerk eerst. Het antwoord van het netwerk gaat ongewijzigd terug en wordt
 * nooit bewaard. Nooit een eigen `new Response`.
 */
function navigatie(req, pad) {
  let netwerk = fetch(req).then(
    function (antwoord) {
      if (antwoord.status < 500) return antwoord;
      return bewaardeHtml(pad).then(function (html) {
        return html || antwoord;
      });
    },
    function (fout) {
      return bewaardeHtml(pad).then(function (html) {
        if (html) return html;
        throw fout;
      });
    },
  );
  return binnenGrens(netwerk, pad);
}

/**
 * Het antwoord van het netwerk, of na NAVIGATIE_GRENS_MS de bewaarde HTML: bij
 * één streepje bereik hangt het openen anders zolang het besturingssysteem
 * wacht. Is er geen bewaarde HTML, dan blijft de worker op het netwerk wachten.
 */
function binnenGrens(netwerk, pad) {
  return new Promise(function (klaar, mislukt) {
    let beslist = false;
    let klok = setTimeout(function () {
      bewaardeHtml(pad).then(
        function (html) {
          if (html && !beslist) {
            beslist = true;
            klaar(html);
          }
        },
        function (fout) {
          console.warn('sw: stored html is unreadable', fout);
        },
      );
    }, NAVIGATIE_GRENS_MS);
    netwerk.then(
      function (antwoord) {
        clearTimeout(klok);
        if (!beslist) {
          beslist = true;
          klaar(antwoord);
        }
      },
      function (fout) {
        clearTimeout(klok);
        if (!beslist) {
          beslist = true;
          mislukt(fout);
        }
      },
    );
  });
}

/**
 * Onderschept de worker dit verzoek? Elke `nee` betekent: de browser doet het
 * zelf, zonder cache van deze worker. Geëxporteerd naar de test via `self`.
 */
function soortVerzoek(req) {
  if (req.method !== 'GET') return 'netwerk';
  if (req.headers.has('authorization')) return 'netwerk';
  let url = new URL(req.url);
  if (url.origin !== self.location.origin) return 'netwerk';
  if (nooitOnderscheppen(url.pathname)) return 'netwerk';
  if (req.mode === 'navigate') return 'navigatie';
  if (url.search || !magUitCache(url.pathname)) return 'netwerk';
  return 'schil';
}

function wisAlles() {
  return schilCaches().then(function (namen) {
    return Promise.all(
      namen.map(function (n) {
        return caches.delete(n);
      }),
    );
  });
}

if (NOODSCHAKELAAR) {
  self.addEventListener('install', function () {
    self.skipWaiting();
  });
  self.addEventListener('activate', function (e) {
    e.waitUntil(wisAlles().then(function () {
      return self.clients.claim();
    }));
  });
} else {
  self.addEventListener('install', function (e) {
    e.waitUntil(
      installeer().then(function () {
        return self.skipWaiting();
      }),
    );
  });

  self.addEventListener('activate', function (e) {
    e.waitUntil(
      ruimOp().then(function () {
        return self.clients.claim();
      }),
    );
  });

  self.addEventListener('fetch', function (e) {
    let req = e.request;
    let soort = soortVerzoek(req);
    if (soort === 'netwerk') return;
    let pad = new URL(req.url).pathname;
    if (soort === 'navigatie') {
      e.respondWith(navigatie(req, pad));
      return;
    }
    e.respondWith(
      uitCache(pad)
        .catch(function () {
          return undefined;
        })
        .then(function (r) {
          return r || fetch(req);
        }),
    );
  });
}

// ── Pushmeldingen (QS8-114, QS8-124) ────────────────────────────────────────


self.addEventListener('push', (event) => {
  event.waitUntil(toonMelding(event.data));
});

async function toonMelding(data) {
  const bericht = leesBericht(data);

  // ⚠️ Een push zonder bruikbare inhoud mag niet in een lege melding eindigen,
  //    maar hem negeren mag ook niet: sommige browsers trekken de
  //    push-toestemming in als een worker een bericht ontvangt zonder iets te
  //    tonen. Vandaar alleen de titel, zonder tekst: de merknaam is taalneutraal (QS8-797).
  await self.registration.showNotification(bericht.titel, {
    body: bericht.body,
    icon: '/icon-192.png',
    badge: '/badge-72.png',
    // Meldingen over hetzelfde onderwerp vervangen elkaar in plaats van te
    // stapelen. Vier ongelezen nudges is drie te veel.
    tag: bericht.soort,
    data: { pad: bericht.pad },
  });
}

function leesBericht(data) {
  const leeg = {
    titel: 'GoalBuddies',
    body: '',
    pad: '/',
    soort: 'algemeen',
  };

  if (!data) return leeg;

  try {
    const inhoud = data.json();
    return {
      titel: typeof inhoud.titel === 'string' && inhoud.titel !== '' ? inhoud.titel : leeg.titel,
      body: typeof inhoud.body === 'string' && inhoud.body !== '' ? inhoud.body : leeg.body,
      pad: typeof inhoud.pad === 'string' && inhoud.pad.startsWith('/') ? inhoud.pad : leeg.pad,
      soort: typeof inhoud.soort === 'string' && inhoud.soort !== '' ? inhoud.soort : leeg.soort,
    };
  } catch {
    // ⚠️ Geen lege catch (coderegel 14): de payload was geen JSON, en dan is de
    //    melding met alleen de titel het juiste antwoord. Niets tonen is het verkeerde.
    return leeg;
  }
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(openPad(event.notification.data && event.notification.data.pad));
});

/**
 * ⚠️ Een bestaand venster hergebruiken en niet blind een nieuw tabblad openen.
 *    Anders staat er na drie meldingen drie keer dezelfde app open, elk met een
 *    eigen sessie en een eigen realtime-abonnement.
 */
function veiligPad(pad) {
  if (typeof pad !== 'string' || !pad.startsWith('/')) return '/';
  try {
    const url = new URL(pad, self.location.origin);
    return url.origin === self.location.origin ? url.pathname + url.search + url.hash : '/';
  } catch {
    return '/';
  }
}

async function openPad(pad) {
  // ⚠️ `startsWith('/')` alléén is niet genoeg, en dat is een echte route naar
  //    buiten: `//evil.com` begint met een schuine streep en is voor de browser
  //    een protocol-relatieve URL. `clients.openWindow('//evil.com')` opent dan
  //    gewoon `https://evil.com` — een melding van GoalBuddies die op een
  //    vreemde site uitkomt. `venster.navigate()` is per spec al tot dezelfde
  //    origin beperkt, maar `openWindow()` is dat niet.
  //
  // ⚠️ En ook `/\evil.com` of `/<tab>/evil.com` kwam door die toets heen: de
  //    URL-parser maakt van een backslash een schuine streep en haalt tabs weg
  //    (security-review QS8-916, L1). Daarom nu de uitkomst van de parser zelf:
  //    het doel moet op deze origin uitkomen.
  const doel = veiligPad(pad);
  const vensters = await clients.matchAll({ type: 'window', includeUncontrolled: true });

  for (const venster of vensters) {
    if ('focus' in venster) {
      if ('navigate' in venster) await venster.navigate(doel);
      return venster.focus();
    }
  }

  return clients.openWindow(doel);
}
