/** Verified page publisher; this is separate from a paper author affiliation. */
export interface PaperPublisher {
  name: string;
  evidenceUrl: string;
  kind: "official" | "community";
}

/** Institutions explicitly named in a paper's author block, with a link to that evidence. */
export interface PaperAttribution {
  parserVersion?: number;
  institutions: string[];
  evidenceUrl: string;
  checkedAt: string;
  status: "verified" | "unverified" | "unavailable";
}
