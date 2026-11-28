import { lookup } from "dns/promises";
import { isIP } from "net";

export type Unfurled = { url: string; title: string | null; image: string | null; site: string };

/** No peeking inside our own network: loopback, private, link-local and similar ranges are refused. */
function privateAddress(ip: string) {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    return v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:127.") || v.startsWith("::ffff:10.") || v.startsWith("::ffff:192.168.");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

export function cleanUrl(raw: string): URL | null {
  try {
    const u = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".") || u.username || u.password) return null;
    return u;
  } catch {
    return null;
  }
}

const meta = (html: string, key: string) => {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${key}["']`, "i");
  const m = re.exec(html);
  return (m?.[1] ?? m?.[2] ?? "").trim() || null;
};
const decode = (s: string | null) => s?.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").slice(0, 200) ?? null;

/**
 * A title, picture and site name for a link, so it shows as a card.
 * Best effort: four seconds, the first 300 KB, public addresses only.
 * If anything fails the link still posts, just without a preview.
 */
export async function unfurl(raw: string): Promise<Unfurled | null> {
  const u = cleanUrl(raw);
  if (!u) return null;
  const site = u.hostname.replace(/^www\./, "");
  const bare = { url: u.toString(), title: null, image: null, site };
  try {
    // Follow redirects by hand, checking every hop, so a public link can't bounce us inward.
    let at = u, res: Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      const { address } = await lookup(at.hostname);
      if (privateAddress(address)) return bare;
      res = await fetch(at, { redirect: "manual", signal: AbortSignal.timeout(4000), headers: { "user-agent": "Mozilla/5.0 (compatible; FamCircleBot/1.0; link preview)", accept: "text/html" } });
      const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
      if (!next) break;
      const n = cleanUrl(new URL(next, at).toString());
      if (!n) return bare;
      at = n;
    }
    if (!res) return bare;
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("html") || !res.body) return bare;
    const reader = res.body.getReader();
    let html = "";
    const dec = new TextDecoder();
    while (html.length < 300_000) {
      const { done, value } = await reader.read();
      if (done) break;
      html += dec.decode(value, { stream: true });
      if (/<\/head>/i.test(html)) break;
    }
    reader.cancel().catch(() => {});
    const title = decode(meta(html, "og:title") ?? meta(html, "twitter:title") ?? (/<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]?.trim() || null));
    let image = meta(html, "og:image") ?? meta(html, "twitter:image");
    if (image) {
      try { image = new URL(image, at).toString(); if (!image.startsWith("https://")) image = null; } catch { image = null; }
    }
    const name = decode(meta(html, "og:site_name")) ?? site;
    return { url: u.toString(), title, image, site: name };
  } catch {
    return bare;
  }
}
