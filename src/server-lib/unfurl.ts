import type { UnfurledMetadata } from "../types/room.ts";
import { assertSafePublicUrl } from "./ssrf.ts";

const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 6000;
const MAX_HTML_BYTES = 512 * 1024;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/\s+/g, " ")
    .trim();
}

function extractMeta(html: string, keys: string[]): string | undefined {
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const patterns = [
      new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${escaped}["'][^>]+content=["']([^"']+)["']`, "i"),
      new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name|itemprop)=["']${escaped}["']`, "i"),
    ];
    for (const re of patterns) {
      const m = html.match(re);
      if (m?.[1]) return decodeHtmlEntities(m[1]);
    }
  }
  return undefined;
}

function extractTitleTag(html: string): string | undefined {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (m?.[1]) return decodeHtmlEntities(m[1]);
  return undefined;
}

function parsePriceToCents(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/,/g, "").match(/(\d+(?:\.\d{1,2})?)/);
  if (!cleaned) return null;
  const num = Number.parseFloat(cleaned[1]);
  if (!Number.isFinite(num) || num <= 0 || num > 10_000_000) return null;
  return Math.round(num * 100);
}

function extractJsonLdPrice(html: string): { priceCents: number | null; currency?: string } {
  const scripts = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const match of scripts) {
    try {
      const data = JSON.parse(match[1]);
      const queue: unknown[] = Array.isArray(data) ? [...data] : [data];
      while (queue.length > 0) {
        const node = queue.shift();
        if (!node || typeof node !== "object") continue;
        const obj = node as Record<string, unknown>;
        if (obj.offers) {
          queue.push(obj.offers);
        }
        if (Array.isArray(obj["@graph"])) {
          queue.push(...obj["@graph"]);
        }
        if (obj.price !== undefined) {
          const cents = parsePriceToCents(String(obj.price));
          if (cents !== null) {
            return {
              priceCents: cents,
              currency: typeof obj.priceCurrency === "string" ? obj.priceCurrency.toUpperCase() : undefined,
            };
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return { priceCents: null };
}

export async function unfurlProductUrl(rawUrl: string): Promise<UnfurledMetadata> {
  let currentUrl = await assertSafePublicUrl(rawUrl);
  let res: Response | null = null;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    res = await fetch(currentUrl.toString(), {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        "user-agent": "QuietCartBot/1.0 (+https://quietcart.app)",
        accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
        "accept-language": "en-US,en;q=0.9",
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) break;
      const nextUrl = new URL(location, currentUrl);
      currentUrl = await assertSafePublicUrl(nextUrl.toString());
      continue;
    }
    break;
  }

  const domain = currentUrl.hostname.replace(/^www\./, "");

  if (!res || !res.ok) {
    return {
      url: currentUrl.toString(),
      title: domain,
      domain,
      priceCents: null,
      currency: "USD",
    };
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
    return {
      url: currentUrl.toString(),
      title: domain,
      domain,
      priceCents: null,
      currency: "USD",
    };
  }

  const reader = res.body?.getReader();
  let html = "";
  if (reader) {
    const decoder = new TextDecoder();
    let totalBytes = 0;
    while (totalBytes < MAX_HTML_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      html += decoder.decode(value, { stream: true });
    }
    html += decoder.decode();
    reader.cancel().catch(() => {});
  } else {
    html = (await res.text()).slice(0, MAX_HTML_BYTES);
  }

  const title =
    extractMeta(html, ["og:title", "twitter:title"]) ||
    extractTitleTag(html) ||
    domain;

  const description = extractMeta(html, ["og:description", "twitter:description", "description"]);

  let image = extractMeta(html, ["og:image", "og:image:secure_url", "twitter:image"]);
  if (image) {
    try {
      const resolved = new URL(image, currentUrl);
      if (resolved.protocol === "http:" || resolved.protocol === "https:") {
        image = resolved.toString();
      } else {
        image = undefined;
      }
    } catch {
      image = undefined;
    }
  }

  const metaPrice = extractMeta(html, [
    "product:price:amount",
    "og:price:amount",
    "price",
    "twitter:data1",
  ]);
  const metaCurrency = extractMeta(html, [
    "product:price:currency",
    "og:price:currency",
    "priceCurrency",
  ]);

  let priceCents = parsePriceToCents(metaPrice);
  let currency = metaCurrency ? metaCurrency.toUpperCase() : "USD";

  if (priceCents === null) {
    const jsonLd = extractJsonLdPrice(html);
    if (jsonLd.priceCents !== null) {
      priceCents = jsonLd.priceCents;
      if (jsonLd.currency) currency = jsonLd.currency;
    }
  }

  return {
    url: currentUrl.toString(),
    title: title.slice(0, 160),
    description: description?.slice(0, 260),
    image,
    domain,
    priceCents,
    currency,
  };
}
