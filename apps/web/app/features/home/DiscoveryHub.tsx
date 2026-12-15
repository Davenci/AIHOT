import { Link } from "react-router";

const lanes = [
  { key: "ai-models", number: "01", title: "模型与研究", detail: "大模型 · Agent · 重要论文", tone: "from-indigo-500/15 to-sky-500/5" },
  { key: "paper", number: "02", title: "论文与发现", detail: "机器学习 · 具身 · 自动驾驶", tone: "from-violet-500/15 to-fuchsia-500/5" },
  { key: "ai-products", number: "03", title: "产品与工具", detail: "AI 应用 · 开源 · 开发者工具", tone: "from-cyan-500/15 to-teal-500/5" },
  { key: "industry", number: "04", title: "公司与产业", detail: "产品落地 · 公司动态 · 科技政策", tone: "from-orange-500/15 to-amber-500/5" },
  { key: "tip", number: "05", title: "开源与实践", detail: "工程方法 · 教程 · 评测", tone: "from-emerald-500/15 to-lime-500/5" },
  { key: "opinion", number: "06", title: "科技观察", detail: "趋势分析 · 安全 · 行业观点", tone: "from-pink-500/15 to-rose-500/5" },
] as const;

const sourceGroups = ["学术科研", "官方一手", "专业科技媒体", "开发者社区", "中文科技媒体", "网络安全"] as const;

export function DiscoveryHub() {
  return (
    <section aria-labelledby="discovery-title" className="relative mb-7 overflow-hidden rounded-[28px] border border-line-soft bg-[radial-gradient(ellipse_at_top_right,var(--color-accent-soft),transparent_55%),linear-gradient(135deg,var(--color-bg),var(--color-well))] px-4 py-5 sm:px-6 sm:py-6">
      <div className="pointer-events-none absolute -right-12 -top-16 size-48 rounded-full border border-accent/10" aria-hidden="true" />
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">AI · TECH BRIEFING</p>
          <h2 id="discovery-title" className="text-[23px] font-semibold leading-tight tracking-tight text-ink sm:text-[28px]">AI 科技全景雷达</h2>
          <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-ink-3 sm:text-[14px]">从前沿研究、模型与产品，到开源实践和产业变化；具身智能仍是重点专题，不再是唯一范围。</p>
        </div>
        <Link to="/all" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-ink px-4 text-[13px] font-medium text-bg transition-transform hover:-translate-y-0.5">
          浏览全部动态 <span aria-hidden="true">→</span>
        </Link>
      </div>

      <div className="relative mt-5 grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
        {lanes.map((lane) => (
          <Link key={lane.key} to={`/all?category=${lane.key}`} className={`group min-h-[104px] rounded-2xl border border-line-soft bg-gradient-to-br ${lane.tone} p-3.5 transition-all hover:-translate-y-0.5 hover:border-accent/30 hover:shadow-sm sm:p-4`}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold tracking-[0.14em] text-ink-4">{lane.number}</span>
              <span aria-hidden="true" className="text-[14px] text-accent transition-transform group-hover:translate-x-0.5">↗</span>
            </div>
            <h3 className="mt-2 text-[14px] font-semibold text-ink sm:text-[15px]">{lane.title}</h3>
            <p className="mt-1 text-[11px] leading-snug text-ink-3 sm:text-[12px]">{lane.detail}</p>
          </Link>
        ))}
      </div>

      <div className="relative mt-4 flex flex-wrap items-center gap-2 border-t border-line-soft pt-3">
        <span className="mr-1 text-[11px] font-medium text-ink-4">多源信号</span>
        {sourceGroups.map((group) => <span key={group} className="rounded-full bg-bg/80 px-2.5 py-1 text-[10px] text-ink-3 ring-1 ring-inset ring-line-soft">{group}</span>)}
      </div>
    </section>
  );
}
