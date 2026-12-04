import { lookup } from "node:dns/promises";
import net from "node:net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata",
]);

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map((n) => Number(n));
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function isBlockedIPv4(ip: string): boolean {
  if (!net.isIPv4(ip)) return true;
  const n = ipv4ToInt(ip);
  const inRange = (cidrBase: string, maskBits: number) => {
    const base = ipv4ToInt(cidrBase);
    const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
    return (n & mask) === (base & mask);
  };

  return (
    inRange("0.0.0.0", 8) ||       // "This" network
    inRange("10.0.0.0", 8) ||      // Private RFC1918
    inRange("100.64.0.0", 10) ||   // CGNAT RFC6598
    inRange("127.0.0.0", 8) ||     // Loopback
    inRange("169.254.0.0", 16) ||  // Link-local / Cloud metadata (169.254.169.254)
    inRange("172.16.0.0", 12) ||   // Private RFC1918
    inRange("192.0.0.0", 24) ||    // IETF protocol assignments
    inRange("192.0.2.0", 24) ||    // TEST-NET-1
    inRange("192.168.0.0", 16) ||  // Private RFC1918
    inRange("198.18.0.0", 15) ||   // Benchmarking
    inRange("198.51.100.0", 24) || // TEST-NET-2
    inRange("203.0.113.0", 24) ||  // TEST-NET-3
    inRange("224.0.0.0", 4) ||     // Multicast
    inRange("240.0.0.0", 4)        // Reserved / Broadcast
  );
}

function isBlockedIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === "::" || normalized === "::1") return true;
  if (normalized.startsWith("::ffff:")) {
    const mapped = normalized.slice(7);
    if (net.isIPv4(mapped)) return isBlockedIPv4(mapped);
  }
  // Unique-local fc00::/7 (fc00..fdff)
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
  // Link-local fe80::/10 (fe80..febf)
  if (/^fe[89ab][0-9a-f]:/i.test(normalized)) return true;
  // Multicast ff00::/8
  if (normalized.startsWith("ff")) return true;
  return false;
}

export function isBlockedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) return isBlockedIPv4(ip);
  if (version === 6) return isBlockedIPv6(ip);
  return true;
}

export async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid URL format.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http and https URLs are supported.");
  }

  if (parsed.username || parsed.password) {
    throw new Error("URLs with embedded credentials are not allowed.");
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".localhost")
  ) {
    throw new Error("Blocked local or internal hostname.");
  }

  if (net.isIP(hostname) !== 0) {
    if (isBlockedIp(hostname)) {
      throw new Error("Blocked private or reserved IP address.");
    }
    return parsed;
  }

  const records = await lookup(hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error("Hostname could not be resolved.");
  }

  for (const rec of records) {
    if (isBlockedIp(rec.address)) {
      throw new Error("Resolved IP address is private or reserved.");
    }
  }

  return parsed;
}
