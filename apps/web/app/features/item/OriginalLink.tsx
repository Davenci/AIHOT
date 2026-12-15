import { IconExternal } from "../../components/icons";

/** An actual external anchor, above the card's detail-link overlay, usable without JavaScript. */
export function OriginalLink({ href }: { href: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label="查看原文"
      className="relative z-10 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-accent bg-accent-soft px-4 text-[13px] font-medium text-accent transition-colors hover:bg-accent-softer lg:min-h-9">
      查看原文 <IconExternal size={14} />
    </a>
  );
}
