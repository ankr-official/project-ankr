/* global process */
/**
 * vite build 후 실행 — 크롤러·SNS 미리보기용 정적 페이지 + sitemap 생성
 *
 * GitHub Pages는 `/event/row1208` 요청에 `event/row1208.html`을 200으로 서빙한다.
 * 각 파일은 dist/index.html(앱 셸)과 동일하되 title·description·OG·JSON-LD만 이벤트별로 교체하므로
 * 사용자에게는 기존과 똑같이 SPA가 뜨고, JS를 실행하지 않는 봇은 이벤트 메타를 읽는다.
 *
 * 홈(index.html)에도 다가오는 이벤트 목록을 본문으로 넣고, AI용 요약 llms.txt를 함께 생성한다.
 *
 * 사용: node scripts/generate-pages.js [distDir]
 */
import { readFileSync, writeFileSync, mkdirSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST = resolve(process.argv[2] || resolve(__dirname, "../dist"));
const BASE_URL = "https://ankr.kr";
const DEFAULT_OG_IMAGE = `${BASE_URL}/og-image.png`;
// 이벤트 페이지 템플릿(본문 구조)을 마지막으로 바꾼 날짜 — 모든 이벤트 페이지의 실제 수정일 하한.
// 본문·링크 구조를 크게 바꾸면 이 값도 그 배포일로 갱신할 것 (임의 날짜 금지: 틀린 lastmod는 구글이 사이트 전체에서 무시)
const EVENT_TEMPLATE_UPDATED = "2026-12-17";

// 환경변수 우선, 없으면 .env 파일에서 읽기
let dbUrl = process.env.VITE_FIREBASE_DATABASE_URL;
if (!dbUrl) {
  try {
    const env = readFileSync(resolve(__dirname, "../.env"), "utf-8");
    dbUrl = env.match(/VITE_FIREBASE_DATABASE_URL=(.+)/)?.[1]?.trim();
  } catch {
    // .env 없음
  }
}
if (!dbUrl) {
  console.error("VITE_FIREBASE_DATABASE_URL is not set");
  process.exit(1);
}

const escapeHtml = (str) =>
  String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");

// <script> 안에 넣는 JSON — "</script>" 등으로 태그가 깨지지 않게 "<" 이스케이프
const safeJson = (obj) => JSON.stringify(obj).replace(/</g, "\\u003c");

const toArray = (val) => {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === "string") return val.split(",").map((s) => s.trim()).filter(Boolean);
  return Object.values(val);
};

// schedule은 UTC 자정 ISO라 앞 10자리가 KST 날짜
const scheduleDate = (schedule) => (typeof schedule === "string" ? schedule.slice(0, 10) : "");

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

// "YYYY-MM-DD" → "2024년 8월 17일 (토)" (schedule 날짜 문자열 기준이라 타임존 무관)
const formatDateKo = (date) => {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return date;
  return `${y}년 ${m}월 ${d}일 (${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
};

// UTC ISO → KST "HH:mm"
const toKSTTime = (iso) => {
  const d = new Date(iso);
  if (!iso || isNaN(d)) return null;
  return new Date(d.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(11, 16);
};

// UTC ISO → "YYYY-MM-DDTHH:mm:ss+09:00"
const toKSTIso = (iso) => {
  const d = new Date(iso);
  if (isNaN(d)) return null;
  return `${new Date(d.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 19)}+09:00`;
};

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`fetch failed: ${url} (${res.status})`);
  return res.json();
}

/** 템플릿 치환 — 대상이 없으면 index.html 구조가 바뀐 것이므로 빌드 실패 */
const replaceOnce = (html, pattern, replacement, label) => {
  if (!pattern.test(html)) throw new Error(`template tag not found: ${label}`);
  return html.replace(pattern, replacement);
};

const metaPattern = (attr, key) => new RegExp(`<meta\\s+${attr}="${key}"\\s+content="[^"]*"\\s*/>`);

function renderPage(template, { title, description, url, image, jsonLd, rootHtml }) {
  const t = escapeHtml(title);
  const d = escapeHtml(description);
  const u = escapeHtml(url);
  let html = template;

  html = replaceOnce(html, /<title>[\s\S]*?<\/title>/, `<title>${t}</title>`, "title");
  html = replaceOnce(html, /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${u}" />`, "canonical");
  html = replaceOnce(html, metaPattern("name", "description"), `<meta name="description" content="${d}" />`, "description");
  html = replaceOnce(html, metaPattern("property", "og:url"), `<meta property="og:url" content="${u}" />`, "og:url");
  html = replaceOnce(html, metaPattern("property", "og:title"), `<meta property="og:title" content="${t}" />`, "og:title");
  html = replaceOnce(html, metaPattern("property", "og:description"), `<meta property="og:description" content="${d}" />`, "og:description");
  html = replaceOnce(html, metaPattern("name", "twitter:title"), `<meta name="twitter:title" content="${t}" />`, "twitter:title");
  html = replaceOnce(html, metaPattern("name", "twitter:description"), `<meta name="twitter:description" content="${d}" />`, "twitter:description");

  if (image) {
    const i = escapeHtml(image);
    html = replaceOnce(html, metaPattern("property", "og:image"), `<meta property="og:image" content="${i}" />`, "og:image");
    html = replaceOnce(html, metaPattern("name", "twitter:image"), `<meta name="twitter:image" content="${i}" />`, "twitter:image");
    // 1200x630은 기본 og-image.png 기준 — 포스터 이미지엔 맞지 않으므로 제거
    html = html.replace(/\s*<meta property="og:image:(width|height)" content="\d+" \/>/g, "");
  }

  if (jsonLd) {
    html = replaceOnce(html, /<\/head>/, `    <script type="application/ld+json">${safeJson(jsonLd)}</script>\n    </head>`, "</head>");
  }

  if (rootHtml) {
    // 크롤러용 본문. 숨기지 않고 실제로 보이는 텍스트로 둔다 (숨긴 텍스트·배경색과 같은 글자색은 스팸 정책 위반)
    // React가 마운트하면서 #root 내용을 통째로 교체하므로 사용자에겐 JS 로드 전 잠깐만 보임
    // 색은 index.css의 :root / :root.dark(index.html 인라인 스크립트가 첫 페인트 전 적용)를 상속해 앱 테마와 맞춤
    html = replaceOnce(
      html,
      /<div id="root"><\/div>/,
      `<div id="root"><main style="max-width:640px;margin:0 auto;padding:24px 16px;line-height:1.7">${rootHtml}</main></div>`,
      "#root",
    );
  }

  return html;
}

const eventLink = (e) =>
  e ? `<a href="/event/${e.id}">${escapeHtml(e.event_name || "이벤트")}</a> (${scheduleDate(e.schedule)})` : "";

function eventPage(template, id, event, prev, next) {
  const name = event.event_name || "이벤트";
  const date = scheduleDate(event.schedule);
  const genres = toArray(event.genre).join(", ");
  const title = `${name} | ANKR.KR`;
  const description = [date, event.location, genres].filter(Boolean).join(" · ");
  const url = `${BASE_URL}/event/${id}`;
  // 기존 EventSeoHelmet과 동일: Twitter 이미지는 large, Worker 이미지는 no-op
  const image = event.img_url ? event.img_url.replace(/(name=)[^&]*/, "$1large") : DEFAULT_OG_IMAGE;

  const startDate = (event.time_start && toKSTIso(event.time_start)) || date;
  const endDate = event.time_end ? toKSTIso(event.time_end) : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name,
    startDate,
    ...(endDate && { endDate }),
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    // confirm된 이벤트만 생성되므로 Scheduled. 상세 주소 데이터는 없어 국가만 명시
    // performer·offers는 데이터가 없어 생략 (가짜 값은 구조화 데이터 가이드라인 위반)
    eventStatus: "https://schema.org/EventScheduled",
    location: {
      "@type": "Place",
      name: event.location || "미정",
      address: { "@type": "PostalAddress", addressCountry: "KR" },
    },
    image,
    url,
    description,
    organizer: { "@type": "Organization", name: "ANKR.KR", url: BASE_URL },
  };

  const times = [
    ["입장", toKSTTime(event.time_entrance)],
    ["시작", toKSTTime(event.time_start)],
    ["종료", toKSTTime(event.time_end)],
  ]
    .filter(([, t]) => t)
    .map(([label, t]) => `${label} ${t}`)
    .join(" · ");
  const rows = [
    ["날짜", date && formatDateKo(date)],
    ["시간", times],
    ["장소", event.location],
    ["장르", genres],
  ].filter(([, v]) => v);

  const rootHtml = [
    `<p><a href="/">ANKR.KR</a> · 한국 서브컬쳐 DJ 이벤트 캘린더</p>`,
    `<h1>${escapeHtml(name)}</h1>`,
    `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${escapeHtml(v)}</dd>`).join("")}</dl>`,
    event.etc ? `<p style="white-space:pre-line">${escapeHtml(event.etc)}</p>` : "",
    /^https?:\/\//i.test(event.event_url || "") ? `<p><a href="${escapeHtml(event.event_url)}" rel="nofollow noopener">이벤트 SNS 게시물</a></p>` : "",
    prev || next
      ? `<nav><ul>${prev ? `<li>이전 이벤트: ${eventLink(prev)}</li>` : ""}${next ? `<li>다음 이벤트: ${eventLink(next)}</li>` : ""}</ul></nav>`
      : "",
  ].join("");

  return renderPage(template, { title, description, url, image, jsonLd, rootHtml });
}

// 예정/종료 판단 — 앱과 동일: time_start 있으면 시각 비교, 없으면 KST 날짜 비교
const isUpcoming = (e, now) => {
  if (e.time_start) return !(new Date(e.time_start) < now);
  const todayKST = new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return !(scheduleDate(e.schedule) < todayKST);
};

// "2026년 12월 24일 (목) 19:00"
const eventWhen = (e) => {
  const date = scheduleDate(e.schedule);
  const time = toKSTTime(e.time_start);
  return [date && formatDateKo(date), time].filter(Boolean).join(" ");
};

const SITE_SUMMARY =
  "한국 서브컬쳐 DJ 이벤트(애니송클럽·아니쿠라, 원곡, 리믹스, 리듬게임 등)의 일정·장소·장르를 모아 보여주는 캘린더입니다.";

// 홈 정적 본문 — JS를 실행하지 않는 크롤러(대부분의 AI 크롤러 포함)가 다가오는 일정을 읽도록
function homeRootHtml(upcoming, recentPast, generatedAt) {
  const item = (e) =>
    `<li>${escapeHtml(eventWhen(e))} — <a href="/event/${e.id}">${escapeHtml(e.event_name || "이벤트")}</a>` +
    `${e.location ? ` · ${escapeHtml(e.location)}` : ""}` +
    `${toArray(e.genre).length ? ` · ${escapeHtml(toArray(e.genre).join(", "))}` : ""}</li>`;
  return [
    `<h1>ANKR.KR · 한국 서브컬쳐 DJ 이벤트 캘린더</h1>`,
    `<p>${escapeHtml(SITE_SUMMARY)}</p>`,
    `<h2>다가오는 이벤트</h2>`,
    upcoming.length ? `<ul>${upcoming.map(item).join("")}</ul>` : `<p>등록된 예정 이벤트가 없습니다.</p>`,
    recentPast.length ? `<h2>최근 지난 이벤트</h2><ul>${recentPast.map(item).join("")}</ul>` : "",
    `<p>${escapeHtml(generatedAt)} 기준 · 3시간마다 갱신</p>`,
  ].join("");
}

// 마크다운 한 줄 텍스트 — 줄바꿈·링크 문법 문자로 목록 구조를 깨거나 가짜 링크·섹션을 만들지 못하게
const mdText = (str) => String(str ?? "").replace(/\s+/g, " ").replace(/([\\[\]<>`])/g, "\\$1").trim();

// llms.txt (https://llmstxt.org) — AI가 사이트 구조와 최신 일정을 바로 파악하도록 하는 마크다운 요약
function buildLlmsTxt(upcoming, total, generatedAt) {
  const line = (e) => {
    const extra = mdText([e.location, toArray(e.genre).join(", ")].filter(Boolean).join(" · "));
    return `- [${mdText(`${eventWhen(e)} ${e.event_name || "이벤트"}`)}](${BASE_URL}/event/${e.id})${extra ? `: ${extra}` : ""}`;
  };
  return [
    "# ANKR.KR",
    "",
    `> ${SITE_SUMMARY}`,
    "",
    `- 모든 날짜·시간은 한국 표준시(KST, UTC+9) 기준입니다.`,
    `- 이벤트마다 상세 페이지(${BASE_URL}/event/row{번호})가 있고, 날짜·시간·장소·장르·주최 SNS 링크와 schema.org Event 구조화 데이터를 담고 있습니다.`,
    `- 전체 이벤트 페이지 목록(${total}개, 2012년~): ${BASE_URL}/sitemap.xml`,
    `- 이 파일은 ${generatedAt} 기준이며 3시간마다 갱신됩니다.`,
    "",
    "## 다가오는 이벤트",
    "",
    ...(upcoming.length ? upcoming.map(line) : ["- 등록된 예정 이벤트가 없습니다."]),
    "",
    "## 페이지",
    "",
    `- [홈 (이벤트 캘린더)](${BASE_URL}/): 예정·지난 이벤트 목록과 달력`,
    `- [이용약관](${BASE_URL}/terms)`,
    `- [개인정보 처리방침](${BASE_URL}/privacy)`,
    "",
  ].join("\n");
}

const STATIC_PAGES = [
  { path: "privacy", title: "개인정보 처리방침 | ANKR.KR", description: "ANKR.KR 개인정보 처리방침" },
  { path: "terms", title: "이용약관 | ANKR.KR", description: "ANKR.KR 이용약관" },
  { path: "tree2026", title: "2026 ANKR.KR 트리", description: "2026년 각 달의 행사를 하나씩 골라 나만의 크리스마스 트리를 꾸며보세요." },
];

function buildSitemap(urls) {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map(({ loc, lastmod, changefreq, priority }) =>
      [
        "  <url>",
        `    <loc>${loc}</loc>`,
        lastmod ? `    <lastmod>${lastmod}</lastmod>` : "",
        `    <changefreq>${changefreq}</changefreq>`,
        `    <priority>${priority}</priority>`,
        "  </url>",
      ]
        .filter(Boolean)
        .join("\n"),
    ),
    "</urlset>",
    "",
  ].join("\n");
}

async function main() {
  // 재실행 시 index.html엔 이전 실행의 홈 본문이 들어 있으므로 빈 #root로 되돌려 템플릿으로 사용
  const template = readFileSync(resolve(DIST, "index.html"), "utf-8").replace(
    /<div id="root"><main[\s\S]*?<\/main><\/div>/,
    '<div id="root"></div>',
  );

  const years = await fetchJson(`${dbUrl}/data_v3/meta/years.json`);
  if (!Array.isArray(years)) throw new Error("meta/years is not an array");

  const sitemapUrls = [{ loc: BASE_URL, changefreq: "daily", priority: "1.0" }];
  mkdirSync(resolve(DIST, "event"), { recursive: true });

  // 전체 연도의 confirm 이벤트를 일정순으로 모아 이전/다음 링크 연결 (과거 이벤트도 내부 링크로 발견되도록)
  const all = [];
  for (const year of years) {
    const events = await fetchJson(`${dbUrl}/data_v3/${year}.json`);
    if (!events) continue;
    for (const [id, event] of Object.entries(events)) {
      if (event?.confirm && /^row\d+$/.test(id)) all.push({ id, ...event });
    }
  }
  const sortKey = (e) => e.time_start || e.schedule || "";
  all.sort((a, b) => sortKey(a).localeCompare(sortKey(b)) || a.id.localeCompare(b.id, undefined, { numeric: true }));

  all.forEach((event, i) => {
    const { id } = event;
    writeFileSync(resolve(DIST, "event", `${id}.html`), eventPage(template, id, event, all[i - 1], all[i + 1]), "utf-8");
    sitemapUrls.push({
      loc: `${BASE_URL}/event/${id}`,
      // 실제 수정일 = max(admin 저장 시각 updated_at, 템플릿 변경일). 행사 날짜를 넣으면 미래 날짜가 되어 신호가 무시됨
      lastmod: [EVENT_TEMPLATE_UPDATED, toKSTIso(event.updated_at)?.slice(0, 10) ?? ""].sort().pop(),
      changefreq: "monthly",
      priority: "0.7",
    });
  });
  const count = all.length;

  for (const page of STATIC_PAGES) {
    const url = `${BASE_URL}/${page.path}`;
    writeFileSync(resolve(DIST, `${page.path}.html`), renderPage(template, { ...page, url }), "utf-8");
    sitemapUrls.push({ loc: url, changefreq: "yearly", priority: "0.3" });
  }

  writeFileSync(resolve(DIST, "sitemap.xml"), buildSitemap(sitemapUrls), "utf-8");

  // 홈 본문 + llms.txt (index.html은 위 페이지들의 템플릿이므로 마지막에 덮어씀)
  const now = new Date();
  const generatedAt = `${new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 16).replace("T", " ")} KST`;
  const upcoming = all.filter((e) => isUpcoming(e, now));
  const recentPast = all.filter((e) => !isUpcoming(e, now)).slice(-10).reverse();
  writeFileSync(
    resolve(DIST, "index.html"),
    renderPage(template, {
      title: "한국 서브컬쳐 DJ 이벤트 캘린더 | ANKR.KR",
      description:
        "한국 서브컬쳐 DJ 공연 일정, 장소 등의 정보를 한눈에 확인할 수 있는 ANKR.KR입니다. 애니송클럽(아니쿠라)을 비롯한 원곡, 리믹스, 리듬게임 등 서브컬쳐 DJ 이벤트 전반의 정보를 제공합니다.",
      url: BASE_URL,
      rootHtml: homeRootHtml(upcoming, recentPast, generatedAt),
    }),
    "utf-8",
  );
  writeFileSync(resolve(DIST, "llms.txt"), buildLlmsTxt(upcoming, count, generatedAt), "utf-8");

  console.log(
    `✅ event pages: ${count}, static pages: ${STATIC_PAGES.length}, sitemap URLs: ${sitemapUrls.length}, home upcoming: ${upcoming.length}`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
