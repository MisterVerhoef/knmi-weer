import { expect, test, type Page } from "@playwright/test";

import {
  buildRadarForecastTimesMock,
  holdRadarFrameRequests,
  mockRecentRadarTimes,
  registerBaselineMocks,
  visibleWeatherScope,
  type RadarFrameGate,
} from "./helpers/weather-mocks";

const FAVORITES_KEY = "knmi-weer-favorites-v1";
const AMSTERDAM_URL = "/?lat=52.37&lon=4.9&naam=Amsterdam";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

/** Eén vaste set radartijden per test, zodat een 5-minutengrens niets verschuift. */
async function mockStableRadar(page: Page) {
  const times = mockRecentRadarTimes();
  const forecastTimes = buildRadarForecastTimesMock(times.defaultTime);
  await page.route("**/api/radar/times", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(times) }),
  );
  await page.route("**/api/radar/forecast/times", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(forecastTimes),
    }),
  );
  return { times, forecastTimes };
}

/** Mobiel start gevouwen (de echte standaard): ster en delen staan dan naast de plaatsnaam. */
async function prepare(page: Page) {
  await registerBaselineMocks(page);
  if (isMobile()) {
    await page.addInitScript(() => {
      window.localStorage.setItem("knmi-weer:top-panel-collapsed", "1");
    });
  }
}

function isMobile() {
  return test.info().project.name === "mobile-chrome";
}

async function openApp(
  page: Page,
  url: string,
  options: { holdFrames?: boolean } = {},
): Promise<Awaited<ReturnType<typeof mockStableRadar>> & { frameGate: RadarFrameGate | null }> {
  await prepare(page);
  const radar = await mockStableRadar(page);
  // Opt-in: hold the frame images so a test can act before any frame loads.
  const frameGate = options.holdFrames ? await holdRadarFrameRequests(page) : null;
  await page.goto(url);
  await expect(page.getByTestId("rain-radar-map")).toBeVisible({ timeout: 15_000 });
  if (!frameGate) {
    await expect(page.getByTestId("rain-radar-map")).toHaveAttribute("data-radar-frame", "loaded", {
      timeout: 45_000,
    });
  }
  return { ...radar, frameGate };
}

function radarClock(page: Page) {
  // Op mobiel toont de uitgeklapte balk dezelfde <time> als de desktopbalk.
  return page.locator('[data-testid="rain-radar-clock"], [data-testid="rain-radar-mini-clock"]').first();
}

/** Zet de focus in het zoekveld (mobiel: via het zoekicoon), zodat de favorieten verschijnen. */
async function openFavorites(page: Page) {
  if (isMobile()) {
    const search = page.getByTestId("top-panel-search");
    if (await search.isVisible()) {
      await search.click();
    }
  }
  // Het zoekveld wordt bij het laden eenmalig opnieuw opgebouwd (mobiel -> desktoplayout);
  // focus daarom opnieuw tot de lijst er staat.
  await expect(async () => {
    await page.getByTestId("location-search-input").focus();
    await expect(page.getByTestId("favorites-list")).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
}

async function expandRadarBarIfNeeded(page: Page) {
  const slider = page.getByTestId("rain-radar-slider");
  if (await slider.isVisible()) {
    return;
  }
  await page.getByRole("button", { name: "Radarbalk uitklappen" }).click();
  await expect(slider).toBeVisible();
}

function sharedParams(page: Page) {
  return new URL(page.url()).searchParams;
}

test.describe("D2: deelbare link", () => {
  test.describe.configure({ timeout: 90_000 });

  test("locatie en radartijd staan in de URL en komen terug in een nieuw venster", async ({
    page,
    browser,
  }) => {
    const { times } = await openApp(page, AMSTERDAM_URL);
    await expandRadarBarIfNeeded(page);

    // Op "nu" staat er geen tijd in de URL. Autoplays may have left "nu", so
    // put the slider back on the starting frame before counting steps. Echt
    // scrubben: de slider staat al op de startpositie, dus eerst één beeld
    // terug (waarde wijzigt, change-event vuurt en pauzeert) en dan terug.
    const slider = page.getByTestId("rain-radar-slider");
    const startIndex = await page.getByTestId("rain-radar-controls").getAttribute("data-initial-index");
    expect(startIndex).toBeTruthy();
    await slider.focus();
    await page.keyboard.press("ArrowLeft");
    await slider.fill(startIndex!);
    await expect.poll(() => sharedParams(page).get("t")).toBeNull();

    // Een eerder radarbeeld kiezen schrijft de tijd in de URL.
    const target = times.times[times.times.length - 7]!; // 30 min vóór nu
    await slider.focus();
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press("ArrowLeft");
    }
    const expectedT = new Date(target).toISOString().slice(0, 16) + "Z";
    await expect.poll(() => sharedParams(page).get("t")).toBe(expectedT);
    expect(sharedParams(page).get("lat")).toBe("52.37");
    expect(sharedParams(page).get("lon")).toBe("4.9");
    expect(sharedParams(page).get("naam")).toBe("Amsterdam");

    // «Deel link» zet precies deze URL op het klembord.
    await page.getByTestId("share-link").click();
    await expect(page.getByTestId("share-status")).toHaveText(/✓\s*Link gekopieerd/);
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    const copiedUrl = new URL(copied);
    expect(copiedUrl.origin).toBe(new URL(page.url()).origin);
    expect(copiedUrl.searchParams.get("t")).toBe(expectedT);
    expect(copiedUrl.searchParams.get("naam")).toBe("Amsterdam");

    // Nieuw venster zonder opgeslagen gegevens: zelfde plek en zelfde radarbeeld.
    const context = await browser.newContext({
      viewport: page.viewportSize() ?? undefined,
      permissions: ["clipboard-read", "clipboard-write"],
    });
    try {
      const fresh = await context.newPage();
      await prepare(fresh);
      await fresh.route("**/api/radar/times", (route) =>
        route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(times) }),
      );
      await fresh.route("**/api/radar/forecast/times", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(buildRadarForecastTimesMock(times.defaultTime)),
        }),
      );
      await fresh.goto(copied);
      await expect(fresh.getByTestId("rain-radar-map")).toHaveAttribute(
        "data-radar-frame",
        "loaded",
        { timeout: 45_000 },
      );
      await expandRadarBarIfNeeded(fresh);
      await expect(radarClock(fresh)).toHaveAttribute("datetime", target);
      await expect.poll(() => sharedParams(fresh).get("t")).toBe(expectedT);
      await expect(fresh.getByTestId("rain-radar-slider")).toHaveAttribute(
        "aria-valuetext",
        /.+/,
      );
      if (isMobile()) {
        await expect(fresh.getByTestId("top-panel-place")).toHaveText("Amsterdam");
      } else {
        await expect(fresh.getByTestId("location-search-input")).toHaveValue(/Amsterdam/);
      }
    } finally {
      await context.close();
    }
  });

  test("een tijd buiten het radarvenster valt terug op nu", async ({ page }) => {
    const { times } = await openApp(page, `${AMSTERDAM_URL}&t=2020-01-01T00:00Z`);
    await expandRadarBarIfNeeded(page);
    const startIndex = await page.getByTestId("rain-radar-controls").getAttribute("data-initial-index");
    expect(startIndex).toBeTruthy();
    // Echt scrubben: de slider staat al op de startpositie, dus eerst één
    // beeld terug (waarde wijzigt, change-event vuurt) en dan terug.
    const slider = page.getByTestId("rain-radar-slider");
    await slider.focus();
    await page.keyboard.press("ArrowLeft");
    await slider.fill(startIndex!);
    await expect(radarClock(page)).toHaveAttribute("datetime", times.defaultTime);
    await expect.poll(() => sharedParams(page).get("t")).toBeNull();
    expect(sharedParams(page).get("naam")).toBe("Amsterdam");
  });

  test("scrubben vóór de auto-start laat de radar gepauzeerd", async ({ page }) => {
    // Verlopen t: terugval op "nu", auto-start blijft voor wie niets aanraakt.
    // De frame-afbeeldingen worden vastgehouden, zodat de scrub hieronder
    // garantiert vóór de auto-start gebeurt (deterministisch, geen sleeps).
    const { times, frameGate } = await openApp(page, `${AMSTERDAM_URL}&t=2020-01-01T00:00Z`, {
      holdFrames: true,
    });
    expect(frameGate).not.toBeNull();
    // Wacht tot de times geladen zijn en de balk staat er (beelden nog niet).
    await expect(page.getByTestId("rain-radar-chrome")).toBeVisible({ timeout: 15_000 });
    await expandRadarBarIfNeeded(page);

    // De times zijn geladen (slider staat er), maar er is nog geen beeld geladen.
    const controls = page.getByTestId("rain-radar-controls");
    await expect(controls).toHaveAttribute("data-initial-index", /.+/, { timeout: 15_000 });
    await expect(page.getByTestId("rain-radar-loading-frames")).toBeVisible();
    const startIndex = (await controls.getAttribute("data-initial-index"))!;

    // Expliciete gebruikersactie (scrub) terwijl de beelden nog laden. De
    // slider staat al op de startpositie, dus eerst één beeld terug (echte
    // waardewijziging) en dan met fill terug naar data-initial-index — anders
    // vuurt het change-event niet en is er geen sprake van een scrub.
    const slider = page.getByTestId("rain-radar-slider");
    await slider.focus();
    await page.keyboard.press("ArrowLeft");
    await slider.fill(startIndex);

    // Laat de vastgehouden beelden los en wacht op een positief signaal dat
    // ze geladen zijn — op dit moment had de auto-start afgevuurd.
    frameGate!.release();
    await expect(page.getByTestId("rain-radar-map")).toHaveAttribute("data-radar-frame", "loaded", {
      timeout: 45_000,
    });
    await expect(page.getByTestId("rain-radar-loading-frames")).toHaveCount(0, { timeout: 45_000 });

    // De late auto-start mag de expliciete scrub niet ongedaan maken: de
    // radar staat nog gepauzeerd en de klok staat nog op "nu".
    const playButton = page.getByTestId("rain-radar-play");
    await expect(playButton).toHaveAccessibleName("Afspelen");
    await expect(playButton).toHaveAttribute("aria-pressed", "false");
    await expect(radarClock(page)).toHaveAttribute("datetime", times.defaultTime);
  });

  test("een kapotte tijd of coördinaat breekt de pagina niet", async ({ page }) => {
    await prepare(page);
    await mockStableRadar(page);
    // Buiten het modeldomein: geen plek, wel een rustige startstand.
    await page.goto("/?lat=40.4&lon=-3.7&naam=Madrid&t=morgen");
    await expect(page.getByTestId("rain-radar-map")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("weather-app")).toBeVisible();
    await expect(page.getByText("Madrid")).toHaveCount(0);
    if (isMobile()) {
      await expect(page.getByTestId("share-link")).toHaveCount(0);
    } else {
      await expect(page.getByTestId("share-link")).toBeDisabled();
    }

    // Geldige plek met een onleesbare tijd: de plek werkt, de tijd wordt genegeerd.
    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam&t=morgen");
    await expect(page.getByTestId("rain-radar-map")).toHaveAttribute("data-radar-frame", "loaded", {
      timeout: 45_000,
    });
    await expect.poll(() => sharedParams(page).get("t")).toBeNull();
    expect(sharedParams(page).get("naam")).toBe("Amsterdam");
  });
});

test.describe("D2: gedeeld tijdstip als chip", () => {
  test.describe.configure({ timeout: 90_000 });

  /** Klok in Europe/Amsterdam, zoals de chip die toont. */
  function amsterdamClock(iso: string) {
    return new Intl.DateTimeFormat("nl-NL", {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: "Europe/Amsterdam",
    }).format(new Date(iso));
  }

  test("geldige t in het venster: chip met klok en «Naar nu», paneel zegt geen «Nu»", async ({
    page,
  }) => {
    if (isMobile()) {
      await page.setViewportSize({ width: 375, height: 812 });
    }
    await prepare(page);
    const { times } = await mockStableRadar(page);
    // 30 minuten vóór de nieuwste observatie: ruim binnen het gemockte venster.
    const target = times.times[times.times.length - 7]!;
    const targetT = new Date(target).toISOString().slice(0, 16) + "Z";
    await page.goto(`${AMSTERDAM_URL}&t=${encodeURIComponent(targetT)}`);
    await expect(page.getByTestId("rain-radar-map")).toHaveAttribute("data-radar-frame", "loaded", {
      timeout: 45_000,
    });

    // De chip is zichtbaar met de klok van het gedeelde moment en «Naar nu».
    const chip = page.getByTestId("shared-time-chip");
    await expect(chip).toBeVisible({ timeout: 15_000 });
    await expect(chip).toContainText("Gedeeld beeld van");
    await expect(chip).toContainText(amsterdamClock(target));
    const nowButton = page.getByTestId("shared-time-now");
    await expect(nowButton).toBeVisible();
    await expect(nowButton).toHaveText("Naar nu");
    const buttonBox = await nowButton.boundingBox();
    expect(buttonBox!.width).toBeGreaterThanOrEqual(44);
    expect(buttonBox!.height).toBeGreaterThanOrEqual(44);

    // Op 375 px mag de compacte bovenbalk niet overstromen of meewikkelen.
    if (isMobile()) {
      const bar = await page.getByTestId("top-panel-compact").boundingBox();
      expect(bar!.width).toBeLessThanOrEqual(375);
      expect(bar!.height).toBeLessThan(64);
    }

    // De radar staat op het gedeelde moment en de URL houdt t vast.
    await expandRadarBarIfNeeded(page);
    await expect(radarClock(page)).toHaveAttribute("datetime", target);
    await expect.poll(() => sharedParams(page).get("t")).toBe(targetT);

    // Op 375 px is de compacte klok zichtbaar, niet afgekapt en vrij van de inklapknop.
    if (isMobile()) {
      const compact = page.getByTestId("rain-radar-clock-compact");
      await expect(compact).toBeVisible();
      const toggle = page.getByTestId("rain-radar-bar-toggle");
      await expect(toggle).toBeVisible();
      const clockBox = await compact.boundingBox();
      const toggleBox = await toggle.boundingBox();
      expect(clockBox!.x + clockBox!.width).toBeLessThanOrEqual(toggleBox!.x);
      const fits = await page
        .getByTestId("rain-radar-clock")
        .evaluate((element) => element.scrollWidth <= element.clientWidth + 1);
      expect(fits).toBe(true);
    }

    // Het detailpaneel claimt geen «Nu» zolang de chip er is. Op mobiel is de
    // sheet-body alleen gemount als de sheet open is (dan is de radarchrome
    // dicht, dus daarna weer inklappen vóór «Naar nu»).
    const sheet = page.getByTestId("weather-bottom-sheet");
    if (isMobile()) {
      await sheet.getByTestId("weather-sheet-expand").click();
      await expect(sheet).toHaveAttribute("data-sheet-snap", "expanded");
    }
    const card = visibleWeatherScope(page).getByTestId("current-weather-card");
    const heading = card.locator("#current-weather-heading");
    await expect(heading).toHaveText("Gedeeld beeld · Amsterdam");
    await expect(card).not.toContainText("Nu ·");
    if (isMobile()) {
      await sheet.getByTestId("weather-sheet-expand").click();
      await expect(sheet).toHaveAttribute("data-sheet-snap", "peek");
      await expect(chip).toBeVisible();
    }

    // «Naar nu» zet de radar op het nieuwste beeld, verbergt de chip en
    // haalt t uit de URL.
    await nowButton.click();
    await expect(page.getByTestId("shared-time-chip")).toHaveCount(0);
    await expect(radarClock(page)).toHaveAttribute("datetime", times.defaultTime);
    await expect.poll(() => sharedParams(page).get("t")).toBeNull();
    if (isMobile()) {
      await sheet.getByTestId("weather-sheet-expand").click();
      await expect(sheet).toHaveAttribute("data-sheet-snap", "expanded");
    }
    await expect(heading).toHaveText("Nu · Amsterdam");
  });

  test("t buiten het venster: melding, kaart geladen, radar op nu, t weg", async ({ page }) => {
    if (isMobile()) {
      await page.setViewportSize({ width: 375, height: 812 });
    }
    await prepare(page);
    const { times } = await mockStableRadar(page);
    await page.goto(`${AMSTERDAM_URL}&t=2020-01-01T00:00Z`);
    await expect(page.getByTestId("rain-radar-map")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("rain-radar-map")).toHaveAttribute("data-radar-frame", "loaded", {
      timeout: 45_000,
    });

    // De kaart is niet leeg en er is geen chip, wel een korte uitleg.
    await expect(page.getByTestId("shared-time-expired")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("shared-time-expired")).toContainText(
      "Dit tijdstip valt niet meer in het radarvenster",
    );
    await expect(page.getByTestId("shared-time-chip")).toHaveCount(0);

    // Op 375 px kan de melding met een 44×44 knop worden gesloten.
    if (isMobile()) {
      const close = page.getByTestId("shared-time-expired-close");
      await expect(close).toBeVisible();
      await expect(close).toHaveAccessibleName("Melding sluiten");
      const closeBox = await close.boundingBox();
      expect(closeBox!.width).toBeGreaterThanOrEqual(44);
      expect(closeBox!.height).toBeGreaterThanOrEqual(44);
      await close.click();
      await expect(page.getByTestId("shared-time-expired")).toHaveCount(0);
    }

    // De klok start op "nu" (de nieuwste observatie) en t is uit de URL.
    // Autoplays may already have moved; snap back to the starting frame with a
    // real scrub (eerst één beeld terug, dan fill — een same-value fill vuurt
    // geen change-event).
    await expandRadarBarIfNeeded(page);
    const startIndex = await page.getByTestId("rain-radar-controls").getAttribute("data-initial-index");
    expect(startIndex).toBeTruthy();
    const slider = page.getByTestId("rain-radar-slider");
    await slider.focus();
    await page.keyboard.press("ArrowLeft");
    await slider.fill(startIndex!);
    await expect(radarClock(page)).toHaveAttribute("datetime", times.defaultTime);
    await expect.poll(() => sharedParams(page).get("t")).toBeNull();
    expect(sharedParams(page).get("naam")).toBe("Amsterdam");
  });
});

test.describe("D2: favorieten", () => {
  test.describe.configure({ timeout: 90_000 });

  test("bewaren, terugroepen, verwijderen en onthouden, alleen in localStorage", async ({ page }) => {
    const writes: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET") {
        writes.push(`${request.method()} ${request.url()}`);
      }
    });

    await openApp(page, AMSTERDAM_URL);

    // Bewaren.
    const toggle = page.getByTestId("favorite-toggle");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("share-status")).toHaveText(/Amsterdam bewaard als favoriet/);
    const stored = await page.evaluate((key) => window.localStorage.getItem(key), FAVORITES_KEY);
    expect(JSON.parse(stored!)).toEqual([{ latitude: 52.37, longitude: 4.9, name: "Amsterdam" }]);

    // Onthouden na herladen (nieuwe sessie, zelfde apparaat).
    await page.goto("/");
    await expect(page.getByTestId("rain-radar-map")).toBeVisible({ timeout: 15_000 });
    await openFavorites(page);
    await expect(page.getByTestId("favorite-item")).toHaveCount(1);
    await expect(page.getByTestId("favorite-select")).toHaveText("Amsterdam");

    // Terugroepen: naar een andere plek gaan en daarna het favoriet gebruiken.
    await page.goto("/?lat=52.09&lon=5.12&naam=Utrecht");
    await expect(page.getByTestId("rain-radar-map")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("favorite-toggle")).toHaveAttribute("aria-pressed", "false");
    await openFavorites(page);
    await page.getByTestId("favorite-select").click();
    await expect.poll(() => sharedParams(page).get("naam")).toBe("Amsterdam");
    expect(sharedParams(page).get("lat")).toBe("52.37");
    await expect(page.getByTestId("favorites-list")).toHaveCount(0);

    // Verwijderen via de ster en via de lijst.
    await expect(page.getByTestId("favorite-toggle")).toHaveAttribute("aria-pressed", "true");
    await openFavorites(page);
    await page.getByTestId("favorite-remove").click();
    await expect(page.getByTestId("favorite-item")).toHaveCount(0);
    if (isMobile()) {
      // Het zoekpaneel was uitgeklapt om de lijst te openen; terug naar de compacte balk.
      await page.getByTestId("top-panel-toggle").click();
    }
    await expect(page.getByTestId("favorite-toggle")).toHaveAttribute("aria-pressed", "false");
    expect(
      JSON.parse((await page.evaluate((key) => window.localStorage.getItem(key), FAVORITES_KEY))!),
    ).toEqual([]);

    // Opnieuw bewaren en weer weghalen met de ster zelf.
    await page.getByTestId("favorite-toggle").click();
    await expect(page.getByTestId("favorite-toggle")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("favorite-toggle").click();
    await expect(page.getByTestId("favorite-toggle")).toHaveAttribute("aria-pressed", "false");

    // Niets gaat naar een server: geen enkel schrijfverzoek, geen favoriet in een URL naar /api.
    expect(writes).toEqual([]);
  });

  test("verwijder-× is 44×44 met toegankelijke naam en «Ongedaan maken» herstelt", async ({
    page,
  }) => {
    await openApp(page, AMSTERDAM_URL);

    // Bewaar Amsterdam als favoriet.
    await page.getByTestId("favorite-toggle").click();
    await expect(page.getByTestId("favorite-toggle")).toHaveAttribute("aria-pressed", "true");

    await openFavorites(page);

    // De verwijderknop is zichtbaar, heeft een 44×44 klikvlak en een naam.
    const remove = page.getByTestId("favorite-remove");
    await expect(remove).toBeVisible();
    await expect(remove).toHaveAccessibleName(/Verwijder .+ uit favorieten/);
    const box = await remove.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);

    // Verwijderen haalt de plek uit de lijst én localStorage en toont de melding.
    await remove.click();
    await expect(page.getByTestId("favorite-item")).toHaveCount(0);
    expect(
      JSON.parse((await page.evaluate((key) => window.localStorage.getItem(key), FAVORITES_KEY))!),
    ).toEqual([]);
    const toast = page.getByTestId("favorite-removed-toast");
    await expect(toast).toBeVisible();
    await expect(toast).toContainText("Amsterdam verwijderd · Ongedaan maken");

    // «Ongedaan maken» herstelt de lijst en localStorage.
    await page.getByTestId("favorite-undo").click();
    await expect(toast).toHaveCount(0);
    // De toast hangt buiten het zoekveld; focus kan wegzakken, daarom de lijst opnieuw openen.
    await openFavorites(page);
    await expect(page.getByTestId("favorite-item")).toHaveCount(1);
    await expect(page.getByTestId("favorite-select")).toHaveText("Amsterdam");
    expect(
      JSON.parse((await page.evaluate((key) => window.localStorage.getItem(key), FAVORITES_KEY))!),
    ).toEqual([{ latitude: 52.37, longitude: 4.9, name: "Amsterdam" }]);
  });

  test("favorieten worden niet naar onze API gestuurd", async ({ page }) => {
    const apiUrls: string[] = [];
    page.on("request", (request) => {
      const url = request.url();
      if (url.includes("/api/")) {
        apiUrls.push(url);
      }
    });
    await openApp(page, AMSTERDAM_URL);
    await page.getByTestId("favorite-toggle").click();
    await expect(page.getByTestId("favorite-toggle")).toHaveAttribute("aria-pressed", "true");
    expect(apiUrls.some((url) => /favor|bewaard/i.test(url))).toBe(false);
    // Alleen de gekozen coördinaten gaan mee voor het weer; geen lijst met plekken.
    expect(apiUrls.every((url) => !url.includes("naam="))).toBe(true);
  });

  test("een kapotte opslag wordt genegeerd", async ({ page }) => {
    await prepare(page);
    await mockStableRadar(page);
    await page.addInitScript((key) => {
      window.localStorage.setItem(key, "{niet-json");
    }, FAVORITES_KEY);
    await page.goto(AMSTERDAM_URL);
    await expect(page.getByTestId("rain-radar-map")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("favorite-toggle")).toHaveAttribute("aria-pressed", "false");
    await page.getByTestId("favorite-toggle").click();
    await expect(page.getByTestId("favorite-toggle")).toHaveAttribute("aria-pressed", "true");
  });

  test("een lege favorietenlijst toont een korte uitleg", async ({ page }) => {
    await openApp(page, AMSTERDAM_URL);
    await openFavorites(page);
    await expect(page.getByTestId("favorites-list")).toBeVisible();
    await expect(page.getByTestId("favorites-empty")).toHaveText(
      "Nog geen favorieten. Kies een plek en tik op de ster.",
    );
    await expect(page.getByTestId("favorite-item")).toHaveCount(0);
  });
});

test.describe("D2: samengeklapte mobiele balk", () => {
  test.describe.configure({ timeout: 90_000 });

  test("ster en delen staan ook in de compacte balk", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "alleen op mobiel");
    await page.setViewportSize({ width: 375, height: 812 });
    await page.addInitScript(() => {
      window.localStorage.setItem("knmi-weer:top-panel-collapsed", "1");
    });
    await openApp(page, AMSTERDAM_URL);
    const bar = page.getByTestId("top-panel-compact");
    await expect(bar).toBeVisible();
    const star = bar.getByTestId("favorite-toggle");
    const share = bar.getByTestId("share-link");
    for (const control of [star, share]) {
      const box = await control.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(43.5);
      expect(box!.height).toBeGreaterThanOrEqual(43.5);
    }
    // De plaatsnaam blijft leesbaar naast de vier knoppen.
    const place = await page.getByTestId("top-panel-place").boundingBox();
    expect(place!.width).toBeGreaterThanOrEqual(90);

    await star.click();
    await expect(star).toHaveAttribute("aria-pressed", "true");
    const heightBeforeShare = (await bar.boundingBox())!.height;
    await share.click();
    await expect(page.getByTestId("share-status")).toHaveText(/✓\s*Link gekopieerd/);
    const heightAfterShare = (await bar.boundingBox())!.height;
    expect(heightAfterShare).toBeLessThanOrEqual(heightBeforeShare + 1);
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(new URL(copied).searchParams.get("naam")).toBe("Amsterdam");
    // De toast verdwijnt na ongeveer 3 seconden, zonder de balk te veranderen.
    await expect(page.getByTestId("share-status")).toHaveCount(0, { timeout: 4500 });
    expect((await bar.boundingBox())!.height).toBeLessThanOrEqual(heightBeforeShare + 1);
  });
});
