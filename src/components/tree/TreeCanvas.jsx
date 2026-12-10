import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toThumbUrl } from "../../utils/imageUtils";
import { TREE_THEMES, DEFAULT_TREE_THEME } from "./treeThemes";

const CANVAS_WIDTH = 600;

// 오너먼트 기준 좌표 (트리 영역 600x580) — 층마다 분기별 3개: 1~3 / 4~6 / 7~9 / 10~12월
// [x, y, 가로 흔들림 ±, 세로 흔들림 ±] — 열람할 때마다 범위 안에서 랜덤 배치 (randomizeOrnaments)
// 범위는 최대로 흔들려도 서로 겹치지 않게 잡음: 같은 층 이웃 간격 - 양쪽 가로 범위 ≥ 53(가로),
// 위아래 층 간격 - 양쪽 세로 범위 ≥ 82(세로 + 캡). 좌표·범위를 바꾸면 이 조건을 다시 확인할 것
const ORNAMENT_BASE = [
  [230, 183, 3, 8], [300, 171, 3, 8], [370, 183, 3, 8],
  [195, 287, 8, 11], [290, 287, 16, 11], [405, 287, 8, 11],
  [175, 393, 8, 11], [310, 393, 18, 11], [425, 393, 8, 11],
  [135, 497, 10, 10], [295, 497, 20, 10], [465, 497, 10, 10],
];
// 포스터 비율 1:1.414 (A판 세로, 가로:세로)
const ORNAMENT_W = 53;
const ORNAMENT_H = 75;
// 오너먼트 테두리 금색 (캡 #F8AC30보다 밝게 — 캡과 테두리가 구분되도록)
const GOLD = "#FCD34D";

// 고정 눈송이 위치 (매 렌더 동일해야 이미지가 안정적)
const SNOW = [
  [40, 70, 3], [110, 30, 2], [520, 50, 3], [570, 140, 2], [80, 210, 2], [540, 260, 3],
  [30, 360, 2], [575, 380, 2], [60, 470, 3], [555, 500, 2], [150, 110, 2], [460, 100, 2],
];

// ── 트리 일러스트 (층층이 늘어진 가지 + 전구 가랜드 + 작은 별 장식) ──

// 한 층: 꼭짓점에서 양옆으로 내려와 끝이 살짝 말려 올라가고, 아랫단은 둥근 물결(가지 끝) 모양
const tierPath = (top, bottom, half, scallops) => {
  const cx = 300;
  const h = bottom - top;
  const left = cx - half;
  const right = cx + half;
  let d = `M${cx},${top} Q${cx - half * 0.72},${top + h * 0.5} ${left},${bottom - h * 0.06}`;
  // 양 끝: 옆선 기울기를 이어받아 둥글게 돌아 아랫단(수평)으로 매끄럽게 연결
  d += ` C${left - half * 0.05},${bottom + h * 0.02} ${left + half * 0.08},${bottom} ${left + half * 0.22},${bottom}`;
  const startX = left + half * 0.22;
  const endX = right - half * 0.22;
  const step = (endX - startX) / scallops;
  // 물결 하나 = 곡선 2개. 이음매(가지 끝)에서 접선이 수평이라 뾰족하지 않고 둥글게 이어짐
  const peak = bottom - h * 0.16;
  for (let i = 0; i < scallops; i++) {
    const x0 = startX + step * i;
    d += ` C${x0 + step * 0.22},${bottom} ${x0 + step * 0.28},${peak} ${x0 + step / 2},${peak}`;
    d += ` C${x0 + step * 0.72},${peak} ${x0 + step * 0.78},${bottom} ${x0 + step},${bottom}`;
  }
  d += ` C${right - half * 0.08},${bottom} ${right + half * 0.05},${bottom + h * 0.02} ${right},${bottom - h * 0.06}`;
  d += ` Q${cx + half * 0.72},${top + h * 0.5} ${cx},${top} Z`;
  return d;
};

// 아래층부터 그려 위층이 덮도록. 테마의 연한/진한 색을 번갈아 깊이감
const TIERS = [
  { top: 250, bottom: 530, half: 270, scallops: 5, fill: "light" },
  { top: 180, bottom: 445, half: 230, scallops: 4, fill: "dark" },
  { top: 120, bottom: 355, half: 190, scallops: 4, fill: "light" },
  { top: 75, bottom: 265, half: 150, scallops: 3, fill: "dark" },
  { top: 52, bottom: 180, half: 105, scallops: 3, fill: "light" },
];

// 처지는 전구 가랜드: 두 점 사이 2차 곡선 위의 점들
const garland = (x0, x1, y, sag, count) =>
  Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const x = x0 + (x1 - x0) * t;
    return [x, y + sag * 4 * t * (1 - t)];
  });
const GARLAND_DOTS = [
  ...garland(235, 365, 150, 22, 11),
  ...garland(175, 425, 228, 34, 17),
  ...garland(140, 460, 318, 38, 21),
  ...garland(110, 490, 408, 40, 25),
];

const starPath = (cx, cy, r) => {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join("L")}Z`;
};
// 오너먼트(포스터)와 겹치지 않는 자리에만 작은 장식
const DECOR_STARS = [
  [300, 112, 9, "#E5343C"], [205, 228, 7, "#FCEA10"], [395, 228, 6, "#6DCAF3"],
  [128, 318, 7, "#F2F2F2"], [470, 322, 7, "#52AE32"], [300, 335, 6, "#6DCAF3"],
  [92, 425, 8, "#6DCAF3"], [508, 430, 7, "#F2F2F2"], [300, 440, 7, "#E5343C"],
  [62, 500, 6, "#FCEA10"], [540, 498, 7, "#E5343C"],
];

function TreeArt({ theme }) {
  return (
    <svg width="600" height="580" viewBox="0 0 600 580" className="absolute inset-0">
      {/* 바닥 그림자: 가운데 진하고 가장자리로 갈수록 투명한 반투명 블랙 */}
      <defs>
        <radialGradient id="tree-ground-shadow">
          <stop offset="0%" stopColor="#000" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#000" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="300" cy="564" rx="290" ry="20" fill="url(#tree-ground-shadow)" />
      {/* 줄기 */}
      <rect x="270" y="470" width="60" height="96" rx="10" fill="#803E12" />
      <rect x="300" y="470" width="30" height="96" rx="0" fill="#69330B" />
      {TIERS.map((t, i) => (
        <path key={i} d={tierPath(t.top, t.bottom, t.half, t.scallops)} fill={theme[t.fill]} />
      ))}
      {GARLAND_DOTS.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.6" fill={theme.lights} opacity="0.92" />
      ))}
      {DECOR_STARS.map(([x, y, r, c], i) => (
        <path key={i} d={starPath(x, y, r)} fill={c === "#F2F2F2" ? theme.paleStar : c} />
      ))}
    </svg>
  );
}

const CAP_WIDTH = 16;
const CAP_HEIGHT = 10;
const CAP_OFFSET = 7; // 캡이 오너먼트 위로 튀어나온 길이

// 캡(#F8AC30)의 위쪽 양 끝이 트리(층 실루엣 합집합) 안에 있는지 — 그리는 것과 같은 tierPath로 판정
const isCapInsideTree = (() => {
  let ctx;
  let paths;
  return (x, y) => {
    if (!ctx) {
      ctx = document.createElement("canvas").getContext("2d");
      paths = TIERS.map((t) => new Path2D(tierPath(t.top, t.bottom, t.half, t.scallops)));
    }
    const capTop = y - ORNAMENT_H / 2 - CAP_OFFSET;
    const inside = (px, py) => paths.some((p) => ctx.isPointInPath(p, px, py));
    return inside(x - CAP_WIDTH / 2, capTop) && inside(x + CAP_WIDTH / 2, capTop);
  };
})();

const jitter = (range) => Math.round((Math.random() * 2 - 1) * range);

/** 기준 좌표에서 랜덤하게 흐트러뜨림. 캡이 트리를 벗어나면 다시 뽑고, 끝내 실패하면 기준 좌표 */
const randomizeOrnaments = () =>
  ORNAMENT_BASE.map(([bx, by, rx, ry]) => {
    for (let attempt = 0; attempt < 30; attempt++) {
      const x = bx + jitter(rx);
      const y = by + jitter(ry);
      if (isCapInsideTree(x, y)) return [x, y];
    }
    return [bx, by];
  });

/** 썸네일 → 실패 시 원본. 미리 로드해 보고 결정 (background-image는 onError가 없음) */
function usePosterSrc(imgUrl) {
  const [src, setSrc] = useState(() => (imgUrl ? toThumbUrl(imgUrl) : null));
  useEffect(() => {
    if (!imgUrl || src === imgUrl) return;
    const probe = new Image();
    probe.onerror = () => setSrc(imgUrl);
    probe.src = src;
    return () => { probe.onerror = null; };
  }, [imgUrl, src]);
  return src;
}

/**
 * 오너먼트 칸. 포스터는 <img>가 아니라 칸 자체의 background(cover)로 그림 —
 * 일부 안드로이드에서 PNG 저장 시 칸 안 <img> 크기가 작게 잡혀 아래·오른쪽에 검은 바탕이 드러났음
 */
function OrnamentSlot({ x, y, month, event, onClick }) {
  const posterSrc = usePosterSrc(event?.img_url);
  const base = event ? "#111827" : `linear-gradient(${GOLD}33, ${GOLD}33), #111827`;
  return (
    <button
      type="button"
      onClick={onClick}
      title={event ? `${month}월 · ${event.event_name}` : `${month}월 행사 고르기`}
      className="absolute rounded-xl overflow-hidden flex items-center justify-center transition-transform active:scale-105 mouse:hover:scale-105"
      style={{
        left: x - ORNAMENT_W / 2,
        top: y - ORNAMENT_H / 2,
        width: ORNAMENT_W,
        height: ORNAMENT_H,
        border: `3px solid ${GOLD}`,
        // 빈 슬롯도 불투명: 어두운 바탕 위에 금색을 20% 겹침 (뒤 가지·전구가 비치지 않게)
        background: posterSrc ? `center / cover no-repeat url(${JSON.stringify(posterSrc)}), #111827` : base,
      }}
    >
      {!posterSrc && (
        <span className="text-lg font-bold" style={{ color: event ? "#fff" : GOLD }}>
          {month}
        </span>
      )}
    </button>
  );
}

/** 600px 고정 폭 트리. 좁은 화면에서는 scale로 축소 (영수증과 같은 패턴), 저장 시 원본 크기로 렌더링 */
export function TreeCanvas({ year, picks, eventsById, onSlotClick, themeKey = DEFAULT_TREE_THEME }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const [scale, setScale] = useState(1);
  const [canvasHeight, setCanvasHeight] = useState(0);
  // 페이지를 열 때마다 새 배치. 열람 중에는 유지되어 화면과 저장 PNG가 같음
  const [ornaments] = useState(randomizeOrnaments);

  useLayoutEffect(() => {
    const update = () => {
      if (!containerRef.current || !canvasRef.current) return;
      setScale(Math.min(1, containerRef.current.offsetWidth / CANVAS_WIDTH));
      setCanvasHeight(canvasRef.current.offsetHeight);
    };
    update();
    const ro = new ResizeObserver(update);
    if (containerRef.current) ro.observe(containerRef.current);
    if (canvasRef.current) ro.observe(canvasRef.current);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      className="w-full max-w-[600px] mx-auto overflow-hidden rounded-xl"
      style={{ height: canvasHeight > 0 ? canvasHeight * scale : undefined }}
    >
      <div
        ref={canvasRef}
        id="year-end-tree-target"
        className="relative w-[600px] bg-[linear-gradient(180deg,#0b1026_0%,#13204a_55%,#1c2f5e_100%)] text-white"
        style={{ transform: `scale(${scale})`, transformOrigin: "top left" }}
      >
        {/* Title */}
        <div className="pt-7 text-center">
          <p className="text-[11px] font-mono tracking-[0.4em] text-amber-200/80 uppercase">Year-End Special</p>
          <h2 className="mt-1 text-2xl font-bold text-amber-50">MY {year} ANKR.KR TREE</h2>
        </div>

        {/* Tree */}
        <div className="relative h-[580px]">
          {SNOW.map(([x, y, r], i) => (
            <span
              key={i}
              className="absolute rounded-full bg-white/70"
              style={{ left: x, top: y, width: r * 2, height: r * 2 }}
            />
          ))}
          <TreeArt theme={TREE_THEMES[themeKey] || TREE_THEMES[DEFAULT_TREE_THEME]} />
          {/* 그림자·광채는 box-shadow 대신 radial-gradient — iOS Safari는 PNG 저장(foreignObject) 시 blur box-shadow를 어긋나게 그림 */}
          <span
            className="absolute pointer-events-none"
            style={{
              left: 300 - 56,
              top: 22 + 28 - 56,
              width: 112,
              height: 112,
              background: "radial-gradient(closest-side, rgba(254,203,77,0.65) 45%, rgba(254,203,77,0))",
            }}
          />
          {/* 꼭대기 장식: ANKR 로고 (SVG <image>는 PNG 저장 시 빠질 수 있어 <img>로) */}
          <img
            src="/tree/ankr-logo-gold.svg"
            alt="ANKR"
            className="absolute rounded-full pointer-events-none"
            style={{ left: 300 - 28, top: 22, width: 56, height: 56 }}
          />

          {ornaments.map(([x, y], i) => {
            const month = i + 1;
            const event = eventsById.get(picks[month]);
            return (
              <div key={month}>
              {/* 오너먼트 그림자 (아래로 4px) */}
              <span
                className="absolute pointer-events-none"
                style={{
                  left: x - ORNAMENT_W / 2 - 10,
                  top: y - ORNAMENT_H / 2 - 10 + 4,
                  width: ORNAMENT_W + 20,
                  height: ORNAMENT_H + 20,
                  background: "radial-gradient(closest-side, rgba(0,0,0,0.45) 70%, rgba(0,0,0,0))",
                }}
              />
              {/* 오너먼트 고리 (금색 캡) */}
              <span
                className="absolute z-10 rounded-sm bg-[#F8AC30] border-b-2 border-[#c47f12] pointer-events-none"
                style={{ left: x - CAP_WIDTH / 2, top: y - ORNAMENT_H / 2 - CAP_OFFSET, width: CAP_WIDTH, height: CAP_HEIGHT }}
              />
              <OrnamentSlot
                key={event?.id ?? "empty"}
                x={x}
                y={y}
                month={month}
                event={event}
                onClick={() => onSlotClick(month)}
              />
              </div>
            );
          })}
        </div>

        {/* Legend */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 px-8 pt-6 pb-5 text-[13px]">
          {Array.from({ length: 12 }, (_, i) => {
            const month = i + 1;
            const event = eventsById.get(picks[month]);
            // 1~6월 왼쪽, 7~12월 오른쪽 열
            const order = i < 6 ? i * 2 : (i - 6) * 2 + 1;
            return (
              <div key={month} className="flex items-center gap-2 min-w-0" style={{ order }}>
                <span className="shrink-0 font-mono text-amber-200/90">{String(month).padStart(2, "0")}월</span>
                <span className={`truncate ${event ? "text-white" : "text-white/30"}`}>
                  {event ? event.event_name : "—"}
                </span>
              </div>
            );
          })}
        </div>

        <p className="pb-5 text-center text-[11px] font-mono tracking-[0.2em] text-white/50">ankr.kr/tree2026</p>
      </div>
    </div>
  );
}
