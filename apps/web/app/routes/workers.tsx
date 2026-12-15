import type { Route } from "./+types/workers";
import type { WorkersOverview } from "@aihot/contracts/workers";
import { Link, data } from "react-router";
import { adminGet } from "../lib/admin.server";
import { pageMeta } from "../lib/seo";
import { PhoneBar } from "../components/shell/PhoneBar";
import type { Screen } from "../components/shell/screens";
import { IconArrowLeft, IconArrowRight, IconBolt } from "../components/icons";
import { bj, num } from "../features/admin/format";
import { EventTimeline, ModelSteps, Panel, ReviewDesk, Status, SystemSignals, Throughput } from "../features/workers/panels";
import { itemStage, phaseNames, queueCounts } from "../features/workers/state";
import { useWorkers } from "../features/workers/use-workers";
import "../features/workers/workers.css";

export const handle: Screen = { tab: "me", name: "Workers" };
export const headers = () => ({ "Cache-Control": "private, no-store" });
export const meta = () => pageMeta({ title: "Workers · 运行监控", path: "/workers", noindex: true });

export async function loader({ request }: Route.LoaderArgs) {
  return data(await adminGet<WorkersOverview>(request, "/api/admin/workers"), { headers: headers() });
}

const descriptions = ["订阅与研究列表", "补全正文与时间", "识别行业相关性", "双次评分与摘要", "确认同一事件与新增价值", "按展示规则发布"];

export default function WorkersPage({ loaderData }: Route.ComponentProps) {
  const { snapshot: d, paused, setPaused, busy, error, refresh } = useWorkers(loaderData);
  const worker = d.runs.processes.find(p => p.role === "worker");
  const active = d.runs.queues.filter(q => q.state === "active").reduce((n, q) => n + q.n, 0);
  const queued = d.runs.queues.filter(q => q.state !== "active").reduce((n, q) => n + q.n, 0);
  const stale = Boolean(error);
  return <div className="workers-page mx-auto pb-8">
    <PhoneBar back={{ to: "/more", label: "更多" }} title="Workers" />
    <Link to="/more" className="mb-5 hidden w-fit items-center gap-1 text-xs text-ink-4 hover:text-accent lg:flex"><IconArrowLeft size={14} /> 更多</Link>
    <header className="workers-hero">
      <div className="workers-hero-grid" aria-hidden="true" />
      <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-start">
        <div><p className="workers-eyebrow">具身Hot / OPERATIONS</p><h1 data-page-title="" className="mt-3 text-[32px] font-semibold tracking-tight text-ink sm:text-[38px]">Workers <span className="text-base font-normal tracking-normal text-ink-3">工作现场</span></h1><p className="mt-3 max-w-lg text-sm leading-relaxed text-ink-3">看清每一条内容如何被发现、判断、核验与发布。</p></div>
        <div className="flex flex-wrap items-center gap-2"><Status tone={stale ? "warn" : worker?.alive ? active ? "busy" : "ok" : "bad"}>{stale ? "数据已过期" : worker?.alive ? active ? "正在处理" : "在线 · 等待任务" : "心跳中断"}</Status><span className="text-xs text-ink-4">{d.runs.processes.filter(p => p.role === "worker" && p.alive).length} 个在线 worker</span></div>
      </div>
      <div className="relative mt-6 flex flex-wrap items-center gap-2 border-t border-line-soft pt-4">
        <span className={`workers-live-dot ${paused || stale ? "workers-paused" : ""}`} aria-hidden="true" />
        <p className="mr-auto text-xs text-ink-3" aria-live="polite">{error ?? `${paused ? "已暂停自动刷新" : "每 10 秒读取真实状态"} · 最近检查 ${bj(d.runs.checkedAt, true)}`}</p>
        {error?.includes("登录") && <Link to="/api/auth/login?return=%2Fworkers" reloadDocument className="workers-button">重新登录</Link>}
        <button type="button" className="workers-button" onClick={() => setPaused(!paused)}>{paused ? "继续监控" : "暂停刷新"}</button>
        <button type="button" disabled={busy} className="workers-button" onClick={() => void refresh()}>{busy ? "读取中…" : "立即刷新"}</button>
      </div>
    </header>

    <div className="my-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
      <Metric label="采集状态" value={d.switches.collect ? "已开启" : "已关闭"} note={`${d.summary.healthy}/${d.summary.sources} 信源正常 · ${d.summary.failing} 持续失败`} />
      <Metric label="正在处理 / 排队" value={`${active} / ${queued}`} note={`模型调用${d.switches.models ? "已开启" : "已关闭"} · 空队列不代表服务停机`} />
      <Metric label="24h 新入库 / 预筛拦截" value={`${d.summary.discovered} / ${d.summary.blocked}`} note={`最新发现 ${bj(d.summary.latestDiscovery)}`} />
      <Metric label="24h 新入库中的精选" value={num(d.summary.selected)} note={`最近精选入库 ${bj(d.summary.latestSelected)}`} />
    </div>

    <Panel title="内容处理流程" note="自动审核 · 计数来自真实队列">
      <div className="workers-flow">{phaseNames.map((name, phase) => {
        const { active: working, waiting } = queueCounts(d, phase);
        const tone = working ? "busy" : waiting ? "warn" : "muted";
        return <div key={name} className={`workers-phase workers-${tone}`}><div className="flex items-center justify-between"><span className="workers-phase-number">0{phase + 1}</span><IconBolt size={17} className={working ? "workers-working" : "opacity-35"} /></div><h3 className="mt-4 font-semibold text-ink">{name}</h3><p className="mt-1 min-h-8 text-xs leading-relaxed text-ink-4">{descriptions[phase]}</p><div className="mt-4 flex flex-wrap gap-1 text-[11px]"><Status tone={tone}>{working ? `${working} 执行中` : waiting ? "等待任务" : "当前空闲"}</Status>{waiting > 0 && <span className="self-center text-ink-4">排队 {waiting}</span>}</div>{phase < 5 && <IconArrowRight className="workers-flow-arrow" size={15} />}</div>;
      })}</div>
      <div className="border-t border-line-soft px-5 py-3 text-xs leading-relaxed text-ink-4">预筛和评分共用 content.analyze 队列，两个阶段计数不可相加。预筛不相关会停止处理；通过后独立评分两次，精选门槛 {Object.entries(d.policy.thresholds).map(([tier, score]) => `${tier} ${score}`).join(" / ")}，全部动态门槛 {d.policy.browseFloor}；够分还需确认去重和新增价值。</div>
    </Panel>

    {d.summary.discovered > 0 && d.summary.blocked === d.summary.discovered && <div className="workers-explanation mt-5"><IconCheckMark /><p>过去 24 小时发现的 {d.summary.discovered} 篇内容均被预筛拦截。采集与筛选仍在工作，公开页面暂时没有新稿。<span className="mt-1 block text-xs text-ink-4">最近抓取成功 {bj(d.summary.latestFetch)} · 全部动态最近入库 {bj(d.summary.latestPublic)}</span></p></div>}

    <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"><div className="min-w-0 space-y-5"><Throughput data={d} /><Panel title="最近内容的审核状态" note="最近入库 20 条 · 查看逐篇处理链"><div className="divide-y divide-line-soft">{d.items.length ? d.items.map(item => {
      const stage = itemStage(item);
      return <Link to={`/admin/content/${item.id}`} key={item.id} className="block px-5 py-4 hover:bg-bg-sunk"><div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-4"><span>{item.source}</span><time dateTime={item.discoveredAt} className="num">{bj(item.discoveredAt)}</time><span className="ml-auto"><Status tone={stage.tone}>{stage.label}</Status></span></div><h3 className="mt-2 line-clamp-2 text-sm font-medium leading-relaxed text-ink">{item.title}</h3><div className="mt-3 flex items-center gap-1.5" aria-label={`当前阶段：${stage.label}`}>{phaseNames.map((name, i) => <span key={name} title={name} className={`workers-mini-step ${stage.phase === i ? `workers-${stage.tone}` : ""}`} />)}<span className="ml-2 text-[11px] text-ink-4">{item.score === null ? "未进入评分或尚未完成" : `评分 ${item.score}`}</span></div>{item.error && <p className="mt-2 break-words text-xs text-hot">{item.error}</p>}</Link>;
    }) : <p className="p-6 text-center text-sm text-ink-4">还没有收录内容</p>}</div></Panel><EventTimeline data={d} /></div><div className="min-w-0 space-y-5"><ReviewDesk data={d} /><ModelSteps data={d} /><SystemSignals data={d} /></div></div>
    <footer className="mt-6 flex flex-wrap justify-between gap-2 text-xs text-ink-4"><span>只读监控 · 页面刷新不会触发采集或付费模型调用</span><Link to="/admin/runs" className="text-accent">完整运行记录 →</Link></footer>
  </div>;
}

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return <div className="workers-panel px-5 py-4"><p className="text-xs text-ink-3">{label}</p><strong className="num mt-2 block text-[27px] font-semibold tracking-tight text-ink">{value}</strong><p className="mt-2 text-[11px] leading-relaxed text-ink-4">{note}</p></div>;
}

function IconCheckMark() {
  return <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-accent"><IconBolt size={16} /></span>;
}
