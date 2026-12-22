import "server-only";

import { lookup, type LookupAddress } from "node:dns";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { Agent, fetch } from "undici";

/**
 * Fetches pages that people paste links to.
 *
 * The address comes from outside, so this must never reach the machine or the
 * private network the server runs on. Every connection, including the ones made
 * after a redirect, is checked against the IP address it is about to use.
 */

const USER_AGENT = "UnfuckYourRecipe/1.0 (recipe reader)";
const MAX_BYTES = 6 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 12_000;

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const BLOCKED_STATUSES = new Set([401, 402, 403, 429, 503]);

export type FetchFailure = "invalid" | "blocked" | "missing" | "unreachable";

export class PageError extends Error {
  constructor(
    readonly reason: FetchFailure,
    readonly url: string,
  ) {
    super(`${reason}: ${url}`);
  }
}

export type Page = {
  /** The address after any redirects. */
  url: string;
  html: string;
};

const privateIpv4 = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const) {
  privateIpv4.addSubnet(network, prefix, "ipv4");
}

const publicIpv6 = new BlockList();
publicIpv6.addSubnet("2000::", 3, "ipv6");

// Ranges inside 2000::/3 that can tunnel to an IPv4 address or are reserved.
const reservedIpv6 = new BlockList();
reservedIpv6.addSubnet("2001::", 23, "ipv6");
reservedIpv6.addSubnet("2001:db8::", 32, "ipv6");
reservedIpv6.addSubnet("2002::", 16, "ipv6");

export function isPublicAddress(address: string): boolean {
  switch (isIP(address)) {
    case 4:
      return !privateIpv4.check(address, "ipv4");
    case 6:
      return (
        publicIpv6.check(address, "ipv6") &&
        !reservedIpv6.check(address, "ipv6")
      );
    default:
      return false;
  }
}

const publicOnlyLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) {
      callback(error, "");
      return;
    }

    const allowed = (addresses as LookupAddress[]).filter(({ address }) =>
      isPublicAddress(address),
    );

    if (allowed.length === 0) {
      callback(new Error(`${hostname} is not a public address`), "");
    } else if (options.all) {
      callback(null, allowed);
    } else {
      callback(null, allowed[0].address, allowed[0].family);
    }
  });
};

const dispatcher = new Agent({ connect: { lookup: publicOnlyLookup } });

function assertAllowed(url: URL) {
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const isWebAddress = url.protocol === "https:" || url.protocol === "http:";
  const isPrivateIp = isIP(hostname) !== 0 && !isPublicAddress(hostname);

  // `port` is empty when the link uses the protocol's own default.
  if (!isWebAddress || url.port || url.username || isPrivateIp) {
    throw new PageError("invalid", url.href);
  }
}

async function readBody(body: AsyncIterable<Uint8Array>, url: string) {
  const chunks: Uint8Array[] = [];
  let size = 0;

  for await (const chunk of body) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) throw new PageError("unreachable", url);
    chunks.push(chunk);
  }

  return Buffer.concat(chunks);
}

function decode(body: Buffer, contentType: string) {
  const charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(charset).decode(body);
  } catch {
    return new TextDecoder().decode(body);
  }
}

export async function fetchPage(address: string): Promise<Page> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = new URL(address);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      assertAllowed(url);

      const response = await fetch(url, {
        dispatcher,
        signal,
        redirect: "manual",
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml",
          "accept-language": "en",
        },
      });

      const location = response.headers.get("location");
      if (REDIRECT_STATUSES.has(response.status) && location) {
        await response.body?.cancel();
        url = new URL(location, url);
        continue;
      }

      const contentType = response.headers.get("content-type") ?? "";
      if (!response.ok || !response.body || !/html|xml/i.test(contentType)) {
        await response.body?.cancel();
        if (BLOCKED_STATUSES.has(response.status)) {
          throw new PageError("blocked", url.href);
        }
        throw new PageError(response.ok ? "invalid" : "missing", url.href);
      }

      const body = await readBody(response.body, url.href);
      return { url: url.href, html: decode(body, contentType) };
    }
  } catch (error) {
    if (error instanceof PageError) throw error;
    throw new PageError("unreachable", url.href);
  }

  throw new PageError("unreachable", url.href);
}
