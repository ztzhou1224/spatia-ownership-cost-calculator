// noindex while in development (owner, 2026-11-29): the page, its headers and robots.txt keep the calculator out of search,
// and robots.txt stays crawlable so crawlers can see the noindex.
import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { withRobots } from "../workers/app";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

describe("noindex while in development", () => {
  it("index.html carries the robots meta and keeps its SEO meta", () => {
    const html = read("index.html");
    expect(html).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(html).toContain('<link rel="canonical" href="https://cost.runspatia.com/" />');
    expect(html).toContain("application/ld+json");
  });

  it("robots.txt stays crawlable and names no sitemap", () => {
    const robots = read("public/robots.txt");
    expect(robots).toMatch(/^Allow: \/$/m);
    expect(robots).not.toMatch(/^Disallow: \/$/m);
    expect(robots).not.toMatch(/^Sitemap:/im);
  });

  it("ships no sitemap", () => {
    expect(existsSync(new URL("../public/sitemap.xml", import.meta.url))).toBe(false);
  });

  it("the static assets send X-Robots-Tag", () => {
    expect(read("public/_headers")).toMatch(/^\/\*\n\s+X-Robots-Tag: noindex, nofollow$/m);
  });

  it("the Worker adds X-Robots-Tag to HTML only", () => {
    const html = withRobots(new Response("<!doctype html>", { headers: { "Content-Type": "text/html; charset=utf-8" } }));
    expect(html.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    const js = withRobots(new Response("x", { headers: { "Content-Type": "text/javascript" } }));
    expect(js.headers.get("X-Robots-Tag")).toBeNull();
  });
});

// Google AdSense site verification: the meta tag only, no AdSense script.
describe("AdSense site verification", () => {
  it("index.html carries the google-adsense-account meta", () => {
    expect(read("index.html")).toContain('<meta name="google-adsense-account" content="ca-pub-5955980275109163" />');
  });
});
