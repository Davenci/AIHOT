/** Paper discovery sources whose original arXiv author blocks are checked before writing. */
export const PAPER_SOURCE_IDS = [
  "rss-arxiv-robotics", "json-hf-embodied-papers", "json-alphaxiv-embodied-papers", "web-waymo-research",
] as const;

/** Display translations only; matching and evidence keep the paper's actual institution names. */
export const INSTITUTION_LABELS: Readonly<Record<string, string>> = {
  "Stanford University": "斯坦福大学", "Tsinghua University": "清华大学", "Peking University": "北京大学",
  "Shanghai Jiao Tong University": "上海交通大学", "National University of Singapore": "新加坡国立大学",
  "The Hong Kong University of Science and Technology": "香港科技大学", "Beijing Institute of Technology": "北京理工大学",
  "The Hong Kong Polytechnic University": "香港理工大学", "Sun Yat-sen University": "中山大学",
  "Zhejiang University": "浙江大学", "Westlake University": "西湖大学", "University of Southern California": "南加州大学",
  "Delft University of Technology": "代尔夫特理工大学", "Massachusetts Institute of Technology": "麻省理工学院",
  "Purdue University": "普渡大学", "Stony Brook University": "石溪大学", "Stevens Institute of Technology": "斯蒂文斯理工学院",
  "University of Wisconsin-Madison": "威斯康星大学麦迪逊分校", "Brown University": "布朗大学",
  "The Ohio State University": "俄亥俄州立大学", "The University of Texas at Austin": "得克萨斯大学奥斯汀分校",
  "University of Oxford": "牛津大学", "Rice University": "莱斯大学", "Inclusion AI, Ant Group": "蚂蚁集团 Inclusion AI",
};

/** Original official publication pages; a match does not establish the paper's full author list. */
export const PAPER_PUBLISHERS = [
  { host: "bair.berkeley.edu", path: "/blog/", name: "UC Berkeley · BAIR" },
  { host: "research.google", path: "/blog/", name: "Google Research" },
  { host: "deepmind.google", path: "/blog/", name: "Google DeepMind" },
  { host: "openai.com", path: "/index/", name: "OpenAI" },
  { host: "www.microsoft.com", path: "/en-us/research/", name: "Microsoft Research" },
  { host: "github.blog", path: "/ai-and-ml/", name: "GitHub Blog" },
] as const;
