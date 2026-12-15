import type { ReactNode } from "react";
import { Link } from "react-router";
import type { WorkersOverview } from "@aihot/contracts/workers";
import { ago, bj, duration, num } from "../admin/format";
import { IconArrowUpRight, IconCheck, IconClock } from "../../components/icons";
import { purposeLabels, type Tone } from "./state";

export function Status({ tone = "muted", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`workers-status workers-${tone}`}><i aria-hidden="true" />{children}</span>;
}

export function Panel({ title, note, children, className = "" }: { title: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`workers-panel ${className}`}><header className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-5 py-4"><h2 className="font-semibold text-ink">{title}</h2><span className="text-xs text-ink-4">{note}</span></header>{children}</section>;
}

export function Throughput({ data }: { data: WorkersOverview }) {
  const maximum = Math.max(1, ...data.throughput.map(h => h.fetched));
  return <Panel title="采集节奏" note="最近 24 个整点 · 柱高为成功抓取次数">
    <div className="px-5 pb-5 pt-4">
      <div className="flex items-baseline gap-2"><strong className="num text-3xl text-ink">{num(data.summary.fetched)}</strong><span className="text-sm text-ink-3">次成功抓取 / 24h</span><span className="ml-auto text-xs text-hot">失败 {num(data.summary.fetchFailed)}</span></div>
      <div className="workers-bars" role="img" aria-label={`24 小时抓取趋势，成功 ${data.summary.fetched} 次，失败 ${data.summary.fetchFailed} 次`}>
        {data.throughput.map(h => <div key={h.at} title={`${bj(h.at)} · 成功抓取 ${h.fetched} 次 · 新增 ${h.discovered} 篇`} className="workers-bar-slot"><span style={{ height: `${h.fetched / maximum * 100}%` }} /><i className={h.discovered ? "bg-ok" : "bg-line"} /></div>)}
      </div>
      <div className="mt-3 flex justify-between text-[11px] text-ink-4"><span>{data.throughput[0] && bj(data.throughput[0].at)}</span><span className="flex items-center gap-1.5"><i className="size-1.5 rounded-full bg-ok" />绿点表示有新内容入库</span><span>{data.throughput.at(-1) && bj(data.throughput.at(-1)!.at)}</span></div>
    </div>
  </Panel>;
}

export function ReviewDesk({ data }: { data: WorkersOverview }) {
  const { runs } = data;
  const unknown = runs.receipts.issues.filter(r => r.status === "unknown");
  const deliveries = runs.deliveries;
  const manual = runs.grouping.items.filter(i => i.recovery === "manual");
  const count = unknown.length + deliveries.length + manual.length;
  return <Panel title="核验与审批" note={count ? `${count} 项待关注（当前返回列表）` : "当前没有人工核验事项"}>
    <div className="space-y-4 p-5">
      <p className="text-[13px] leading-relaxed text-ink-3">正常文章自动完成预筛、评分和去重。仅异常结果需要人工核对；这里展示状态，具体处理沿用后台的原因记录和审计。</p>
      <ReviewRow label="精选去重确认" count={runs.grouping.waiting} detail={`${runs.grouping.needsAttention} 条超过 10 分钟 · ${manual.length} 条需人工恢复`} to="/admin/runs" tone={runs.grouping.needsAttention ? "warn" : "muted"} />
      <ReviewRow label="付费回执待核对" count={unknown.length} detail="核对供应商是否计费，再决定放行" to="/admin/runs" tone={unknown.length ? "warn" : "muted"} />
      <ReviewRow label="投递异常待确认" count={deliveries.length} detail="包含失败、结果未知和发送超时" to="/admin/runs" tone={deliveries.length ? "warn" : "muted"} />
      {runs.grouping.items.slice(0, 4).map(i => <Link key={i.articleId} to={`/admin/content/${i.articleId}`} className="block rounded-card bg-bg-sunk p-3 text-sm"><p className="line-clamp-2 font-medium text-ink">{i.title}</p><p className="mt-1 text-xs text-ink-3">{i.recovery === "manual" ? "需人工处理" : i.recovery === "receipt" ? "等待回执恢复" : "自动去重中"} · {ago(i.since, new Date(runs.checkedAt).getTime())}</p>{i.error && <p className="mt-1 break-words text-xs text-hot">{i.error}</p>}</Link>)}
      <Link to="/admin/runs" className="inline-flex items-center gap-1 text-sm font-medium text-accent">打开后台处理 <IconArrowUpRight size={15} /></Link>
    </div>
  </Panel>;
}

function ReviewRow({ label, count, detail, to, tone }: { label: string; count: number; detail: string; to: string; tone: Tone }) {
  return <Link to={to} className="flex items-center gap-3 rounded-card border border-line-soft p-3 transition-colors hover:bg-bg-sunk"><span className={`workers-count workers-${tone} num`}>{count}</span><div className="min-w-0 flex-1"><p className="text-sm font-medium text-ink">{label}</p><p className="mt-1 text-xs leading-relaxed text-ink-4">{detail}</p></div><IconArrowUpRight size={16} className="shrink-0 text-ink-4" /></Link>;
}

export function ModelSteps({ data }: { data: WorkersOverview }) {
  const purposes = [...new Set(data.steps.map(s => s.purpose))];
  return <Panel title="模型工作分布" note="24h 请求回执 · 不是独立进程数量">
    <div className="space-y-4 p-5">{purposes.length === 0 ? <Empty text="24 小时内没有模型请求" /> : purposes.map(purpose => {
      const rows = data.steps.filter(s => s.purpose === purpose);
      const total = rows.reduce((n, r) => n + r.count, 0);
      const completed = rows.filter(r => r.status === "completed").reduce((n, r) => n + r.count, 0);
      const failed = rows.filter(r => r.status === "failed" || r.status === "unknown").reduce((n, r) => n + r.count, 0);
      return <div key={purpose}><div className="flex justify-between gap-2 text-xs"><span className="text-ink-2">{purposeLabels[purpose] ?? purpose}</span><span className="num text-ink-4">完成 {completed} · 异常 {failed} · 共 {total}</span></div><div className="workers-meter mt-2"><span className="bg-accent" style={{ width: `${completed / total * 100}%` }} /><span className="bg-hot" style={{ width: `${failed / total * 100}%` }} /></div></div>;
    })}</div>
  </Panel>;
}

export function SystemSignals({ data }: { data: WorkersOverview }) {
  const failing = data.runs.jobs.filter(j => j.status === "failed");
  return <Panel title="需要关注" note={`${data.summary.healthy} / ${data.summary.sources} 个信源健康`}>
    <div className="divide-y divide-line-soft">
      {data.runs.lagging.length === 0 && failing.length === 0 && <Empty text="暂无延迟信源或失败的定时任务" />}
      {data.runs.lagging.slice(0, 5).map(s => <Link to={`/admin/sources/${encodeURIComponent(s.id)}`} key={s.id} className="block px-5 py-3.5 hover:bg-bg-sunk"><div className="flex flex-wrap justify-between gap-2"><span className="text-sm font-medium text-ink">{s.name}</span><Status tone="warn">{s.health === "failing" ? "连续失败" : "采集延迟"}</Status></div><p className="mt-1.5 break-words text-xs leading-relaxed text-ink-3">{s.last_error ?? "超过预定采集时间"}</p><p className="mt-1 text-[11px] text-ink-4">上次成功 {bj(s.last_ok_at)} · 失败 {s.fail_count} 次</p></Link>)}
      {failing.slice(0, 4).map(j => <Link to="/admin/runs" key={j.job} className="block px-5 py-3.5 hover:bg-bg-sunk"><div className="flex justify-between gap-2"><span className="font-mono text-xs text-ink">{j.job}</span><Status tone="bad">最近运行失败</Status></div><p className="mt-2 break-words text-xs leading-relaxed text-ink-3">{j.error}</p></Link>)}
    </div>
  </Panel>;
}

export function EventTimeline({ data }: { data: WorkersOverview }) {
  return <Panel title="调度事件" note="最近 12 次定时任务 · 北京时间">
    <ol className="workers-events px-5 py-2">{data.runs.timeline.slice(0, 12).map(t => <li key={t.id} className="flex items-start gap-3 py-3"><span className={`mt-0.5 ${t.status === "failed" ? "text-hot" : "text-ok"}`}>{t.status === "ok" ? <IconCheck size={16} /> : <IconClock size={16} />}</span><div className="min-w-0 flex-1"><p className="flex flex-wrap justify-between gap-2"><span className="font-mono text-xs text-ink-2">{t.job}</span><time className="num text-[11px] text-ink-4" dateTime={t.started_at}>{bj(t.started_at)}</time></p><p className="mt-1 text-xs text-ink-4">{t.status === "ok" ? "完成" : t.status === "failed" ? "失败" : "执行中"} · {duration(t.started_at, t.finished_at)}{t.error && <span className="ml-2 break-words text-hot">{t.error}</span>}</p></div></li>)}</ol>
  </Panel>;
}

function Empty({ text }: { text: string }) {
  return <p className="px-2 py-6 text-center text-sm text-ink-4">{text}</p>;
}
