import type { PaperAttribution } from "@aihot/contracts/papers";
import { INSTITUTION_LABELS } from "@aihot/industry/papers";

/** Replace a generic team lead only when the paper supplies verified institution evidence. */
export function attributePaperCopy(copy: { title: string; summary: string | null }, attribution?: PaperAttribution | null) {
  if (attribution?.status !== "verified" || !attribution.institutions.length) return copy;
  const names = attribution.institutions.map(name => INSTITUTION_LABELS[name] ?? name);
  const team = names.length === 1 ? `${names[0]}团队` : `${names.slice(0, 2).join("、")}${names.length > 2 ? "等" : ""}联合团队`;
  const genericLead = /^(?:研究团队|该团队|某团队|作者们?)(?=提出|发布|开源|展示|介绍|研究|使用|通过|构建|设计|发现|认为|给出|将|用|在|对)/;
  return { title: copy.title.replace(genericLead, team), summary: copy.summary?.replace(genericLead, team) ?? null };
}
