import type { PaperPublisher } from "@aihot/contracts/papers";
import { PAPER_PUBLISHERS } from "@aihot/industry/papers";

/** An original report's publisher is evidence of publication, never proof of paper author affiliations. */
export function paperPublisher(original: string): PaperPublisher | null {
  const url = URL.parse(original);
  if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  const official = PAPER_PUBLISHERS.find(publisher => host === publisher.host && url.pathname.startsWith(publisher.path));
  if (official) return { name: official.name, evidenceUrl: original, kind: "official" };
  if (host === "huggingface.co") {
    const account = /^\/blog\/([A-Za-z0-9_-]+)\/[^/]+/.exec(url.pathname)?.[1];
    if (account) return { name: `${account}（Hugging Face）`, evidenceUrl: original, kind: "community" };
  }
  return null;
}
