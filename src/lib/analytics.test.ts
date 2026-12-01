import { afterEach, describe, expect, it, vi } from "vitest";
import { LINE_KEYS } from "./calc";
import { OPT_OUT_COOKIE, optedOut, snake, valueText } from "./analytics";

describe("analytics event names", () => {
  it("every input and line gives a valid GA4 event name (letters, digits, underscores; at most 40 characters)", () => {
    const inputs = ["price", "downPct", "ratePct", "termYears", "pmiPct", "homeType", "sqft", "bedrooms", "yearBuilt", "heating", "cooling", "pool", "liveInHome", "floodZone", "buyFlood", "flDistrict", "txUnits", "electricityUsdPerKwh", "gasUsdPerMcf", "hoaMonthly", "flatChargesYearly", "waterMonthly", "maintenancePct"];
    const names = [...inputs.map((k) => `change_${snake(k)}`), ...inputs.map((k) => `reset_${snake(k)}`), ...LINE_KEYS.map((k) => `reset_line_${k}`)];
    for (const n of names) expect(n).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
    expect(snake("downPct")).toBe("down_pct");
    expect(snake("electricityUsdPerKwh")).toBe("electricity_usd_per_kwh");
  });
  it("values are text of at most 100 characters; a list joined; null is 'not known'", () => {
    expect(valueText(450000)).toBe("450000");
    expect(valueText(null)).toBe("not known");
    expect(valueText(["227-000-00", "227-901-02"])).toBe("227-000-00,227-901-02");
    expect(valueText("x".repeat(300))).toHaveLength(100);
  });
});

describe("owner opt-out cookie", () => {
  it("the name is spatia_notrack and only exactly spatia_notrack=1 counts", () => {
    expect(OPT_OUT_COOKIE).toBe("spatia_notrack");
    expect(optedOut("spatia_notrack=1")).toBe(true);
    expect(optedOut("xspatia_notrack=1")).toBe(false);
    expect(optedOut("spatia_notrack_x=1")).toBe(false);
    expect(optedOut("spatia_notrack=0")).toBe(false);
    expect(optedOut("spatia_notrack=10")).toBe(false);
    expect(optedOut("spatia_notrack")).toBe(false);
    expect(optedOut("")).toBe(false);
    expect(optedOut(null)).toBe(false);
    expect(optedOut(undefined)).toBe(false);
  });
  it("is found among other cookies, with or without spaces", () => {
    expect(optedOut("_ga=GA1.1.1; spatia_notrack=1; theme=dark")).toBe(true);
    expect(optedOut("_ga=GA1.1.1;spatia_notrack=1")).toBe(true);
    expect(optedOut("a=1;  spatia_notrack=1  ")).toBe(true);
    expect(optedOut("_ga=GA1.1.1; xspatia_notrack=1; spatia_notrack=0")).toBe(false);
  });
});

describe("loader and events with the opt-out", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  /** A production page on cost.runspatia.com with the given cookies; returns the module and what it touched. */
  async function page(cookie: string) {
    vi.stubEnv("PROD", true);
    const appendChild = vi.fn();
    const win: { dataLayer?: unknown[] } = {};
    vi.stubGlobal("window", win);
    vi.stubGlobal("location", { hostname: "cost.runspatia.com", origin: "https://cost.runspatia.com", pathname: "/" });
    vi.stubGlobal("document", { cookie, referrer: "", head: { appendChild }, createElement: () => ({}), addEventListener: vi.fn() });
    vi.resetModules();
    const mod = await import("./analytics");
    return { mod, appendChild, win, doc: document as unknown as { cookie: string } };
  }

  it("not opted out: Tag Manager loads and an event is queued (the control)", async () => {
    const { mod, appendChild, win } = await page("_ga=GA1.1.1; theme=dark");
    mod.initAnalytics();
    expect(appendChild).toHaveBeenCalledTimes(1);
    const before = win.dataLayer!.length;
    mod.track("search_address");
    expect(win.dataLayer!.length).toBe(before + 1);
  });

  it("opted out: Tag Manager is not loaded and no event is sent", async () => {
    vi.useFakeTimers();
    try {
      const { mod, appendChild, win } = await page("_ga=GA1.1.1; spatia_notrack=1; theme=dark");
      mod.initAnalytics();
      expect(appendChild).not.toHaveBeenCalled();
      mod.track("search_address");
      mod.trackChange("downPct", 20, 10);
      mod.trackReset("price", 400000);
      mod.trackLine("hoa", 120, 100);
      mod.trackLine("hoa", null, 100);
      vi.runAllTimers();
      expect(win.dataLayer).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("an opt-out set after the page loaded stops later events", async () => {
    const { mod, win, doc } = await page("theme=dark");
    mod.initAnalytics();
    const before = win.dataLayer!.length;
    doc.cookie = "theme=dark; spatia_notrack=1";
    mod.track("search_address");
    expect(win.dataLayer!.length).toBe(before);
  });
});
