import type { WorkersOverview } from "@aihot/contracts/workers";

export type Tone = "ok" | "busy" | "warn" | "bad" | "muted";
export const phaseNames = ["信源采集", "正文提取", "相关性预筛", "评分与写作", "归组去重", "公开发布"];
export const phaseQueues = [
  ["sources.fetch", "sources.fetch-x", "sources.mp"], ["content.extract-body"],
  ["content.analyze"], ["content.analyze"], ["events.group", "events.digest"],
  ["publication.republish-source", "notify.selected", "media.prepare"],
];
export const purposeLabels: Record<string, string> = {
  prefilter_article: "相关性预筛", score_article: "双次独立评分", structure_article: "结构化",
  understand_article: "内容理解", summarize_article: "标题摘要", group_article: "事件归组",
  group_review: "归组复核", group_card: "精选归组", group_card_review: "精选复核",
  story_digest: "事件综述", report_weekly: "周报", report_monthly: "月报", translate_article: "全文翻译",
};

/** Current observed state, never a fabricated percentage of completion. */
export function itemStage(item: WorkersOverview["items"][number]): { label: string; tone: Tone; phase: number } {
  if (item.processing === "failed") return { label: "异常待处理", tone: "bad", phase: -1 };
  if (item.relevance === "block") return { label: "预筛拦截", tone: "muted", phase: 2 };
  if (item.visibility === "withdrawn") return { label: "已撤回", tone: "muted", phase: -1 };
  if (item.released) return { label: "已发布精选", tone: "ok", phase: 5 };
  if (item.selected && item.grouping === "complete") return { label: "等待发布规则放行", tone: "warn", phase: 5 };
  if (item.listed) return { label: "全部动态可见", tone: "ok", phase: 5 };
  if (item.selected && item.grouping !== "complete") return { label: "精选待去重确认", tone: "warn", phase: 4 };
  if (item.body === "pending") return { label: "等待正文", tone: "warn", phase: 1 };
  if (item.error) return { label: "等待重试 / 核验", tone: "warn", phase: -1 };
  if (item.processing === "analyzed") return { label: "已分析 · 未达到展示条件", tone: "muted", phase: 5 };
  if (item.processing === "skipped") return { label: "非编辑内容 · 跳过分析", tone: "muted", phase: -1 };
  return { label: "等待处理", tone: "warn", phase: 0 };
}

export function queueCounts(snapshot: WorkersOverview, phase: number) {
  const queues = snapshot.runs.queues.filter(q => phaseQueues[phase]!.includes(q.name));
  return {
    active: queues.filter(q => q.state === "active").reduce((n, q) => n + q.n, 0),
    waiting: queues.filter(q => q.state !== "active").reduce((n, q) => n + q.n, 0),
  };
}
