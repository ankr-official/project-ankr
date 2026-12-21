import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Helmet } from "react-helmet-async";
import { ref, get } from "firebase/database";
import { toast } from "react-toastify";
import {
  ArrowLeftIcon,
  ArrowDownTrayIcon,
  ArrowPathIcon,
  ShareIcon,
} from "@heroicons/react/24/outline";
import { database } from "../config/firebase";
import { TREE_YEAR } from "../constants";
import { useAuth } from "../contexts/AuthContext";
import { useYearEventData } from "../contexts/EventDataContext";
import { sortByDateTime, toKSTDate, kstDateStr } from "../utils/dateUtils";
import { exportNodeToPng, downloadDataUrl } from "../utils/exportImage";
import { TreeCanvas } from "../components/tree/TreeCanvas";
import { TreeMonthPicker } from "../components/tree/TreeMonthPicker";
import { TreeResetDialog } from "../components/tree/TreeResetDialog";
import { TREE_THEMES, DEFAULT_TREE_THEME } from "../components/tree/treeThemes";

const PAGE_TITLE = `${TREE_YEAR} ANKR.KR 트리`;
const STORAGE_KEY = `ankr-tree-${TREE_YEAR}`;
const SHARE_TEXT = `나의 ${TREE_YEAR} ANKR.KR 트리 🎄\n#2026_ANKR_TREE`;

// 모바일은 공유 시트로 이미지를 바로 첨부, PC는 X 웹 작성창(이미지 첨부 불가)을 열고 직접 첨부
const IS_MOBILE = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

const loadSaved = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      picks: saved.picks || {},
      themeKey: TREE_THEMES[saved.themeKey]
        ? saved.themeKey
        : DEFAULT_TREE_THEME,
    };
  } catch {
    return { picks: {}, themeKey: DEFAULT_TREE_THEME };
  }
};

export default function YearEndTree() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { yearData, loadedYears, loadYear } = useYearEventData();

  const [picks, setPicks] = useState(() => loadSaved().picks);
  const [themeKey, setThemeKey] = useState(() => loadSaved().themeKey);
  const [pickerMonth, setPickerMonth] = useState(null);
  const [showReset, setShowReset] = useState(false);
  // 행사 고르기의 장르 필터 — 달을 바꿔 열어도 유지 (홈 필터와 같은 방식: "all" 또는 복수 선택)
  const [pickerGenres, setPickerGenres] = useState(["all"]);
  const [attendedIds, setAttendedIds] = useState(new Set());
  const [busy, setBusy] = useState(null); // "save" | "share"
  // 마지막으로 만든 이미지 — 같은 트리면 공유 때 재사용 (렌더링이 길면 공유 시트 호출 시점의 사용자 제스처가 만료됨)
  const pngCache = useRef(null);

  // 해가 바뀐 뒤(1월)에도 TREE_YEAR 데이터를 보도록 — 현재 연도가 아니면 1회 로드
  useEffect(() => {
    if (!loadedYears.has(TREE_YEAR)) loadYear(TREE_YEAR);
  }, [loadedYears, loadYear]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ picks, themeKey }));
  }, [picks, themeKey]);

  // 로그인 시 '다녀온 행사'는 선택 리스트 상단 + 배지 (읽기만)
  useEffect(() => {
    if (!user) {
      setAttendedIds(new Set());
      return;
    }
    get(ref(database, `likes/${user.uid}`))
      .then((snap) => {
        const ids = Object.entries(snap.val() || {})
          .filter(([, v]) => v === "attended")
          .map(([k]) => k);
        setAttendedIds(new Set(ids));
      })
      .catch(() => {});
  }, [user]);

  // 공개된 TREE_YEAR 행사, 월(KST)별. 지난 행사만 대상이되 12월은 연말 이벤트 기간이라 예정 행사도 포함
  const eventsByMonth = useMemo(() => {
    const todayKST = kstDateStr(new Date());
    const byMonth = {};
    (yearData[TREE_YEAR] || [])
      .filter((e) => e.confirm && e.schedule)
      .filter(
        (e) =>
          kstDateStr(e.schedule) < todayKST ||
          toKSTDate(e.schedule).getUTCMonth() === 11,
      )
      .filter((e) => toKSTDate(e.schedule).getUTCFullYear() === TREE_YEAR)
      .sort((a, b) => sortByDateTime(a, b))
      .forEach((e) => {
        const month = toKSTDate(e.schedule).getUTCMonth() + 1;
        (byMonth[month] ||= []).push(e);
      });
    return byMonth;
  }, [yearData]);

  // 삭제·숨김·다른 달로 옮겨진 행사는 빈 슬롯으로
  const eventsById = useMemo(() => {
    const map = new Map();
    Object.entries(eventsByMonth).forEach(([month, list]) =>
      list.forEach((e) => picks[month] === e.id && map.set(e.id, e)),
    );
    return map;
  }, [eventsByMonth, picks]);

  const pickedCount = eventsById.size;
  // 12달을 모두 채워야 저장·공유 가능
  const isComplete = pickedCount === 12;

  // PC의 X 공유는 이미지를 저장한 뒤에만 (웹 작성창엔 직접 첨부) — 저장 후 행사·트리 색을 바꾸면 다시 저장해야 함
  const treeSignature = JSON.stringify({
    picks: Object.fromEntries(
      Object.entries(picks).filter(([, id]) => eventsById.has(id)),
    ),
    themeKey,
  });
  const [savedSignature, setSavedSignature] = useState(null);
  const hasSaved = savedSignature === treeSignature;
  const isLoading = !loadedYears.has(TREE_YEAR);

  const togglePickerGenre = (genre) => {
    if (genre === "all") return setPickerGenres(["all"]);
    setPickerGenres((prev) => {
      const next = prev.filter((g) => g !== "all");
      if (next.includes(genre)) {
        const removed = next.filter((g) => g !== genre);
        return removed.length === 0 ? ["all"] : removed;
      }
      return [...next, genre];
    });
  };

  // 선택한 행사만 비움 — 트리 색 등 다른 설정은 유지
  const handleReset = () => {
    setPicks({});
    setShowReset(false);
  };

  const setPick = (month, id) => {
    setPicks((prev) => ({ ...prev, [month]: id }));
    setPickerMonth(null);
  };

  const fileName = `ankr-tree-${TREE_YEAR}.png`;

  // 트리 → { dataUrl, file }. 같은 트리(signature)면 캐시 사용
  const getPng = async () => {
    if (pngCache.current?.signature === treeSignature) return pngCache.current;
    const node = document.getElementById("year-end-tree-target");
    if (!node) throw new Error("tree node missing");
    // Safari는 첫 렌더에서 이미지가 빠지는 경우가 있어 한 번 미리 렌더링
    await exportNodeToPng(node, { width: 600 });
    const dataUrl = await exportNodeToPng(node, { width: 600 });
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], fileName, { type: "image/png" });
    pngCache.current = { signature: treeSignature, dataUrl, file };
    return pngCache.current;
  };

  const handleSave = async () => {
    setBusy("save");
    try {
      const png = await getPng();
      setSavedSignature(treeSignature);
      downloadDataUrl(png.dataUrl, fileName);
      toast.success("트리 이미지를 저장했어요!");
    } catch (error) {
      console.error("Failed to export tree:", error);
      toast.error("이미지를 만들지 못했어요. 잠시 후 다시 시도해주세요.");
    } finally {
      setBusy(null);
    }
  };

  // 모바일은 저장 없이 바로 공유 → 트리가 완성되면 미리 이미지를 만들어 둠
  // (공유 버튼에서 렌더링하면 시간이 걸려 공유 시트 호출 시 사용자 제스처가 만료될 수 있음)
  useEffect(() => {
    if (!IS_MOBILE || !isComplete) return;
    const timer = setTimeout(() => getPng().catch(() => {}), 800);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isComplete, treeSignature]);

  const openXIntent = () =>
    window.open(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(SHARE_TEXT)}`,
      "_blank",
      "noopener,noreferrer",
    );

  const handleShare = async () => {
    // PC: 작성창만 열고, 첨부 안내는 버튼 아래 문구로
    if (!IS_MOBILE) {
      openXIntent();
      return;
    }
    setBusy("share");
    let png;
    try {
      png = await getPng(); // 저장 후에만 활성화되므로 보통 캐시 → 제스처 유지
    } catch (error) {
      console.error("Failed to export tree:", error);
      toast.error("이미지를 만들지 못했어요. 잠시 후 다시 시도해주세요.");
      setBusy(null);
      return;
    }
    try {
      // 모바일: 공유 시트로 트리 이미지 첨부 (X 앱 선택)
      if (navigator.canShare?.({ files: [png.file] })) {
        try {
          await navigator.share({ files: [png.file], text: SHARE_TEXT });
          return;
        } catch (error) {
          if (error?.name === "AbortError") return; // 사용자가 공유 취소
          // 사용자 제스처 만료 등 → 아래 폴백
        }
      }
      // 공유 시트 미지원 모바일 브라우저: 이미지 다운로드 + X 작성창 (X 웹 작성창은 이미지 첨부 불가)
      downloadDataUrl(png.dataUrl, fileName);
      openXIntent();
      toast.info("저장된 트리 이미지를 트윗 작성창에 첨부해주세요!");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen bg-indigo-50/50 dark:bg-[#242424] transition-colors">
      <Helmet>
        <title>{PAGE_TITLE}</title>
      </Helmet>
      <div className="max-w-2xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center gap-3 mb-2">
          <button
            aria-label="홈으로"
            onClick={() => navigate("/")}
            className="p-2 rounded-full text-gray-500 dark:text-gray-400 active:bg-gray-100 mouse:hover:bg-gray-100 dark:active:bg-gray-800 dark:mouse:hover:bg-gray-800 transition-colors"
          >
            <ArrowLeftIcon className="w-5 h-5" />
          </button>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white flex-1">
            {PAGE_TITLE} 🎄
          </h1>
          {/* 백버튼과 같은 폭의 빈 영역 — 제목이 화면 정중앙에 오도록 */}
          <span className="w-9 shrink-0" aria-hidden="true" />
        </div>
        <p className="mb-5 text-sm text-gray-600 dark:text-gray-400">
          빈 칸에 행사를 하나씩 채워 트리를 꾸며보세요.
        </p>

        {/* 초기화 + 트리 색 */}
        <div className="max-w-[600px] mx-auto mb-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowReset(true)}
            disabled={pickedCount === 0}
            className="flex items-center gap-1 p-0 ml-1.5 text-[10pt] font-medium text-indigo-600 dark:text-indigo-400 active:text-indigo-800 mouse:hover:text-indigo-800 dark:active:text-indigo-200 dark:mouse:hover:text-indigo-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ArrowPathIcon className="w-3.5 h-3.5" />
            초기화
          </button>
          <div className="flex-1" />
          <span className="mr-1 text-xs font-medium text-gray-500 dark:text-gray-400">
            트리 색
          </span>
          {Object.entries(TREE_THEMES).map(([key, theme]) => (
            <button
              key={key}
              type="button"
              onClick={() => setThemeKey(key)}
              aria-pressed={themeKey === key}
              // 버튼 자체를 트리 색으로. 선택된 색은 primary 링으로 표시
              className={`px-3 py-1.5 rounded-full text-xs font-medium border border-black/10 dark:border-white/10 transition-[box-shadow,filter] ${
                themeKey === key
                  ? "ring-2 ring-indigo-600 dark:ring-indigo-400 ring-offset-2 ring-offset-indigo-50 dark:ring-offset-[#242424]"
                  : "active:brightness-95 mouse:hover:brightness-95"
              }`}
              style={{ background: theme.button, color: theme.buttonText }}
            >
              {theme.label}
            </button>
          ))}
        </div>

        <TreeCanvas
          themeKey={themeKey}
          year={TREE_YEAR}
          picks={picks}
          eventsById={eventsById}
          onSlotClick={setPickerMonth}
        />

        {/* Controls */}
        <div className="max-w-[600px] mx-auto mt-5 space-y-3">
          {/* 모바일은 공유 시트에서 '이미지 저장'도 가능하므로 공유 버튼만 */}
          <div
            className={`grid gap-2 ${IS_MOBILE ? "grid-cols-1" : "grid-cols-2"}`}
          >
            {!IS_MOBILE && (
              <button
                onClick={handleSave}
                disabled={!isComplete || !!busy}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-sm font-medium bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 border border-gray-200 dark:border-gray-700 active:bg-gray-100 mouse:hover:bg-gray-100 dark:active:bg-gray-700 dark:mouse:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <ArrowDownTrayIcon className="w-4 h-4" />
                {busy === "save" ? "저장 중..." : "이미지 저장"}
              </button>
            )}
            <button
              onClick={handleShare}
              disabled={!isComplete || (!IS_MOBILE && !hasSaved) || !!busy}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-sm font-medium bg-indigo-600 text-white active:bg-indigo-700 mouse:hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ShareIcon className="w-4 h-4" />
              {busy === "share"
                ? "준비 중..."
                : IS_MOBILE
                  ? "공유하기"
                  : "X(Twitter)에 공유"}
            </button>
          </div>
          {(!isComplete || !IS_MOBILE) && (
            <p className="text-center text-[10pt] text-gray-500 dark:text-gray-400">
              {!isComplete
                ? IS_MOBILE
                  ? "12칸을 모두 채우면 공유할 수 있어요."
                  : "12칸을 모두 채우면 저장·공유할 수 있어요."
                : !hasSaved
                  ? "이미지를 저장하면 X(Twitter)에 공유할 수 있어요."
                  : "저장한 트리 이미지를 트윗 작성창에 첨부해주세요."}
            </p>
          )}
        </div>
      </div>

      {showReset && (
        <TreeResetDialog
          onConfirm={handleReset}
          onCancel={() => setShowReset(false)}
        />
      )}

      {pickerMonth && (
        <TreeMonthPicker
          month={pickerMonth}
          events={eventsByMonth[pickerMonth] || []}
          selectedId={
            eventsById.has(picks[pickerMonth]) ? picks[pickerMonth] : null
          }
          attendedIds={attendedIds}
          loading={isLoading}
          selectedGenres={pickerGenres}
          onToggleGenre={togglePickerGenre}
          // 이미 고른 행사를 다시 누르면 그 달을 비움
          onPick={(event) =>
            setPick(
              pickerMonth,
              picks[pickerMonth] === event.id ? null : event.id,
            )
          }
          onClose={() => setPickerMonth(null)}
        />
      )}
    </div>
  );
}
