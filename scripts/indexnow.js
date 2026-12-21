/* global process */
/**
 * 배포 후 실행 — 바뀐 페이지만 IndexNow(https://www.indexnow.org)로 검색엔진(Bing·네이버 등)에 통보
 *
 * 배포 직전 운영 사이트의 sitemap.xml / index.html(이전 상태)과 새 빌드 결과를 비교해
 * - 새로 생긴 이벤트, lastmod가 바뀐 이벤트, 사라진 이벤트(→ 404로 재확인 유도)
 * - 다가오는 이벤트 목록이 실제로 바뀐 경우의 홈
 * 만 보낸다. 바뀐 게 없으면 아무것도 보내지 않음 (안 바뀐 URL 반복 제출은 IndexNow 지침 위반).
 *
 * 키는 공개값이 정상 (검색엔진이 https://ankr.kr/{KEY}.txt 로 소유 확인) — public/{KEY}.txt와 같은 값 유지.
 * 통보 실패는 배포를 막지 않는다 (경고만, 항상 exit 0).
 *
 * 사용: node scripts/indexnow.js <이전 sitemap.xml> <이전 index.html> [distDir]
 *       INDEXNOW_DRY_RUN=1 이면 전송 없이 대상만 출력
 */
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const [oldSitemapPath, oldIndexPath, distArg] = process.argv.slice(2);
const DIST = resolve(distArg || resolve(__dirname, "../dist"));
const HOST = "ankr.kr";
const BASE_URL = `https://${HOST}`;
const KEY = "82e45acbecba8f6ecb8356eab2fbcc29";
const MAX_URLS = 10000; // IndexNow 1회 요청 한도
const DRY_RUN = process.env.INDEXNOW_DRY_RUN === "1";

const read = (path) => (path && existsSync(path) ? readFileSync(path, "utf-8") : "");

/** sitemap.xml → Map(loc → lastmod) */
const parseSitemap = (xml) => {
  const map = new Map();
  for (const m of xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?/g)) {
    map.set(m[1].trim(), (m[2] || "").trim());
  }
  return map;
};

/** 홈 정적 본문 — 매 빌드 바뀌는 "기준 시각" 줄은 빼고 비교 */
const homeBody = (html) =>
  (html.match(/<div id="root"><main[\s\S]*?<\/main><\/div>/)?.[0] || "").replace(/<p>[^<]*KST 기준[^<]*<\/p>/, "");

function collectChanged() {
  const oldMap = parseSitemap(read(oldSitemapPath));
  const newMap = parseSitemap(read(resolve(DIST, "sitemap.xml")));
  // 이전 상태를 못 받았으면(네트워크 오류 등) 전체 제출 대신 건너뜀 — 다음 배포·정기 크롤링에 맡김
  if (oldMap.size === 0 || newMap.size === 0) return { skip: "이전 또는 새 sitemap을 읽지 못함" };

  const urls = [];
  for (const [loc, lastmod] of newMap) {
    if (loc === BASE_URL) continue; // 홈은 아래에서 본문으로 판단
    if (!oldMap.has(loc) || oldMap.get(loc) !== lastmod) urls.push(loc);
  }
  for (const loc of oldMap.keys()) if (!newMap.has(loc)) urls.push(loc);

  const oldHome = homeBody(read(oldIndexPath));
  const newHome = homeBody(read(resolve(DIST, "index.html")));
  if (newHome && oldHome !== newHome) urls.unshift(BASE_URL);

  return { urls };
}

async function main() {
  const { skip, urls } = collectChanged();
  if (skip) return console.log(`IndexNow: 건너뜀 (${skip})`);
  if (urls.length === 0) return console.log("IndexNow: 바뀐 페이지 없음 — 전송 안 함");
  if (urls.length > MAX_URLS) return console.warn(`::warning::IndexNow: ${urls.length}개로 한도 초과 — 전송 안 함`);

  console.log(`IndexNow: ${urls.length}개\n  ${urls.slice(0, 20).join("\n  ")}${urls.length > 20 ? "\n  ..." : ""}`);
  if (DRY_RUN) return console.log("IndexNow: DRY RUN — 전송 안 함");

  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `${BASE_URL}/${KEY}.txt`, urlList: urls }),
  });
  // 200: 접수, 202: 접수(키 확인 대기). 그 외(400/403/422/429)는 경고만
  if (res.status === 200 || res.status === 202) console.log(`IndexNow: 전송 완료 (HTTP ${res.status})`);
  else console.warn(`::warning::IndexNow: HTTP ${res.status} ${await res.text().catch(() => "")}`);
}

main().catch((e) => console.warn(`::warning::IndexNow 실패: ${e.message}`));
