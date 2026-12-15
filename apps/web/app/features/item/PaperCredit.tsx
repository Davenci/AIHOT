import { INSTITUTION_LABELS } from "@aihot/industry/papers";
import type { PaperAttribution, PaperPublisher } from "@aihot/contracts/papers";

/** Missing author evidence and a known official publisher must not look like the same problem. */
export function PaperCredit({ attribution, publisher }: { attribution?: PaperAttribution | null; publisher?: PaperPublisher | null }) {
  const verified = attribution?.status === "verified" && attribution.institutions.length > 0;
  const status = !attribution ? "作者机构：尚未核验" : attribution.status === "unavailable" ? "作者机构：原文暂时无法读取" : "作者机构：未解析到明确署名";
  return (
    <div className="relative z-10 mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[12.5px] leading-relaxed text-ink-3">
      {verified ? <><span>机构：{attribution.institutions.map(name => INSTITUTION_LABELS[name] ?? name).join("、")}</span><a href={attribution.evidenceUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 text-accent hover:underline">核验署名</a></>
        : publisher ? <><span>{publisher.kind === "official" ? "官方发布方" : "发布账号"}：{publisher.name}</span><span className="text-ink-4">作者单位见原文</span></>
        : <span>{status}</span>}
    </div>
  );
}
