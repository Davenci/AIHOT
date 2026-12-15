import { Link } from "react-router";
import type { DailyQuotaResponse, ReportCitation, ReportDetail } from "@aihot/contracts/site";
import { OriginalLink } from "../item/OriginalLink";

function CitationTitle({ item }: { item: ReportCitation }) {
  if (!item.available) return <span className="text-ink-4 line-through">{item.title}</span>;
  if (item.itemId) return <Link to={"/items/" + item.itemId} className="transition-colors hover:text-accent">{item.title}</Link>;
  return <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-accent">{item.title}</a>;
}

function AdditionLabel({ item }: { item: ReportCitation }) {
  if (item.newCandidate) return <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] text-amber-800">当日新增候选</span>;
  if (!item.review) return null;
  return <span className="rounded-full bg-bg-sunk px-2 py-0.5 text-[10px] text-ink-4">{item.reviewCandidate ? "历史候选" : "历史回顾"}</span>;
}

export function DailyFeatured({ report, items }: { report: ReportDetail; items: ReportCitation[] }) {
  if (report.kind !== "daily" || items.length === 0) return null;
  return (
    <section aria-label="每日精选" className="mt-5">
      <header className="mb-3 flex items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.12em] text-accent">DAILY PICKS · {report.key}</p>
          <h2 className="mt-1 text-[20px] font-bold text-ink">今日精选 {items.length}/5</h2>
        </div>
        <Link to={"/daily/" + report.key} className="shrink-0 text-[12px] font-medium text-accent hover:underline">看四栏候选 →</Link>
      </header>
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {items.map((item, index) => (
          <li key={item.itemId ?? item.sourceUrl} className="card flex min-w-0 flex-col rounded-panel p-4">
            <div className="flex items-center gap-2 text-[11px] text-ink-4">
              <span className="num text-[18px] font-bold text-accent">{String(index + 1).padStart(2, "0")}</span>
              <span className="min-w-0 truncate">{item.sourceName}</span>
              <AdditionLabel item={item} />
            </div>
            <h3 className="mt-3 line-clamp-3 text-[15px] font-semibold leading-relaxed text-ink"><CitationTitle item={item} /></h3>
            {item.summary && <p className="mt-2 line-clamp-3 text-[12px] leading-relaxed text-ink-3">{item.summary}</p>}
            {item.available && <div className="mt-auto pt-3"><OriginalLink href={item.sourceUrl} /></div>}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function DailyQuotaSections({ quota }: { quota: DailyQuotaResponse }) {
  return (
    <section aria-label="每日各栏目候选" className="mb-6 mt-4">
      <header className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.12em] text-accent">LIVE DAILY COVERAGE · {quota.date}</p>
          <h2 className="mt-1 text-[18px] font-bold text-ink">当前出刊窗口 · 每栏至少 10 条当期新增</h2>
          <p className="mt-1 text-[12px] text-ink-4">按同一出刊窗口实时更新，不拿历史文章凑数；精选状态逐条标明。信源实际供给不足时显示缺额。</p>
        </div>
        <Link to="/daily" className="text-[12px] font-medium text-accent hover:underline">查看已发布日报 →</Link>
      </header>
      <div className="grid gap-3 lg:grid-cols-2">
        {quota.sections.map((section) => (
          <section key={section.label} className="card min-w-0 rounded-panel p-4">
            <header className="flex items-baseline justify-between gap-3 border-b border-line-soft pb-2">
              <h3 className="font-semibold text-ink">{section.label}</h3>
              <span className="num text-[11px] text-ink-4">{section.items.length}/{section.targetCount} 条当期新增{section.shortfall ? " · 缺 " + section.shortfall : ""}</span>
            </header>
            <ol className="divide-y divide-line-soft">
              {section.items.map((item, index) => (
                <li key={item.itemId} className="py-2.5">
                  <div className="flex min-w-0 items-start gap-2 text-[13px] leading-relaxed text-ink-2">
                    <span className="num shrink-0 text-[11px] text-ink-4">{String(index + 1).padStart(2, "0")}</span>
                    <span className="min-w-0 flex-1"><Link to={"/items/" + item.itemId} className="transition-colors hover:text-accent">{item.title}</Link></span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 pl-6 text-[10px] text-ink-4">
                    <span>{item.sourceName}</span>
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] text-amber-800">{item.selected ? "已精选" : "当日新增候选"}</span>
                    <time dateTime={item.publishedAt}>{item.publishedAt.slice(0, 10)}</time>
                    <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:underline">原文 ↗</a>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </section>
  );
}
