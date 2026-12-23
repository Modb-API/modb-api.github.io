// Carry one validated visit in links only. Never read form values or storage.
(() => {
  const fields = ["source", "medium", "campaign", "content", "term"].map(
    (k) => `utm_${k}`,
  );
  const sources = {
    kit: "referral",
    guide: "referral",
    github: "referral",
    google: "organic",
    bing: "organic",
    baidu: "organic",
    juejin: "social",
    zhihu: "social",
    v2ex: "social",
    reddit: "social",
    x: "social",
  };
  const referrers = {
    "google.com": "google",
    "bing.com": "bing",
    "baidu.com": "baidu",
    "juejin.cn": "juejin",
    "zhihu.com": "zhihu",
    "github.com": "github",
    "guide.modbapi.com": "guide",
    "reddit.com": "reddit",
    "x.com": "x",
    "v2ex.com": "v2ex",
  };
  const params = new URLSearchParams(location.search);
  const [source, medium, ...tags] = fields.map((key) => params.get(key));
  // Only public slugs, not a free-form URL, email, user ID, token or log line.
  const slug =
    /^(?:ai-[a-z-]{2,32}|modb-api-kit|modbapi-cli|(?:claude|gpt|gemini|deepseek|glm|grok|kimi|minimax|guide|coding|code|case|post|article|pricing|juejin|setup|kit|model|switch|client|tool|opencode|codex|cherry|roo|lobe|budget|api|rate|chat|price)(?:[-.][a-z0-9]{1,12}){0,6}|readme(?:-en)?|markdown|home|web|read|faq|bottom|top|end|text|content|header|footer|hero|body|sidebar|nav|cta|inline|referral|social|tutorial|comparison|compare|switching|monthly|tracker|generator|cline|chatbox|lobechat|dify|n8n|nextchat|tools|link|banner|button|detail|card|index)$/;
  const valid =
    Object.hasOwn(sources, source) &&
    (!medium || sources[source] === medium) &&
    fields.every((key) => params.getAll(key).length <= 1) &&
    tags.every(
      (v) =>
        !v ||
        (v.length <= 64 &&
          slug.test(v) &&
          !/(?:sk-|key|secret|password|\d{6})/.test(v)),
    );
  const host = document.referrer
    ? new URL(document.referrer).hostname.replace(/^www\./, "")
    : "";
  const origin = valid ? source : referrers[host] || "kit";
  const page = document.querySelector("[data-visit]");
  const defaults = page.dataset.visit.split(" ");
  const values = [
    origin,
    sources[origin],
    ...defaults.map((value, i) => (valid && tags[i]) || value),
  ];
  for (const a of document.links) {
    const url = new URL(a.href);
    if (
      url.origin !== location.origin &&
      ![
        "https://kit.modbapi.com",
        "https://guide.modbapi.com",
        "https://modbapi.com",
      ].includes(url.origin)
    )
      continue;
    if (
      a.getAttribute("href").startsWith("#") ||
      /\.(json|csv|xml|txt)$/.test(url.pathname)
    )
      continue;
    url.search = "";
    fields.forEach((key, i) => url.searchParams.set(key, values[i]));
    a.href = url.href;
  }
})();
