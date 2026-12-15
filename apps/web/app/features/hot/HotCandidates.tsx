import { Link } from "react-router";
import type { HotCandidate } from "@aihot/contracts/site";
import { OriginalLink } from "../item/OriginalLink";

export function HotCandidates({ items, target, shortfall }: { items: HotCandidate[]; target: number; shortfall: number }) {
  if (!items.length && !shortfall) return null;
  return (
    <section aria-label="当日热点候选" className="mt-7">
      <header className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.12em] text-accent">DAILY CANDIDATES</p>
          <h2 className="mt-1 text-[18px] font-bold text-ink">当日热点候选 · {items.length}/{target}{shortfall ? "（缺 " + shortfall + "）" : ""}</h2>
          <p className="mt-1 max-w-3xl text-[12px] leading-relaxed text-ink-4">以下为“非真实热度排名”的当日候选补位：只取当前日报窗口内新增的具身相关内容，按编辑评分与时效排序；是否入选精选会逐条标明。</p>
        </div>
      </header>
      {!items.length ? <p className="rounded-panel bg-bg-sunk p-4 text-[12px] text-ink-4">当前窗口尚无可展示的新增候选，不能用往期文章或无关内容补数。</p> : <ol className="card divide-y divide-line-soft overflow-hidden">
        {items.map((item, index) => (
          <li key={item.itemId} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
            <span className="num text-[13px] font-semibold text-ink-4">{String(index + 1).padStart(2, "0")}</span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] text-ink-4">{item.section} · {item.sourceName} · {item.publishedAt.slice(0, 10)} · {item.selected ? "已精选" : "当日新增候选"}</p>
              <h3 className="mt-1 text-[14px] font-semibold leading-relaxed text-ink"><Link to={"/items/" + item.itemId} className="hover:text-accent">{item.title}</Link></h3>
              {item.summary && <p className="mt-1 line-clamp-2 text-[12px] text-ink-3">{item.summary}</p>}
            </div>
            <OriginalLink href={item.sourceUrl} />
          </li>
        ))}
      </ol>}
    </section>
  );
}
