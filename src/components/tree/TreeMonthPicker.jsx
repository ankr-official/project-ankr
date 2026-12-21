import { useState, useMemo } from "react";
import { XMarkIcon, MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { useScrollLock } from "../../hooks/useScrollLock";
import { useBackdropClose } from "../../hooks/useBackdropClose";
import { EventPickerList } from "../EventPickerList";
import { matchesKeyword, toArray, GENRES } from "../../utils/eventFormUtils";

/** 연말 트리: 특정 월의 행사 중 하나를 고르는 모달 (AttendedPicker와 같은 셸·리스트) */
export function TreeMonthPicker({ month, events, selectedId, attendedIds, onPick, onClose, loading, selectedGenres, onToggleGenre }) {
  useScrollLock(true);
  const [keyword, setKeyword] = useState("");

  // 홈 필터와 같은 기본 장르(원곡 ~ Any Song)만, 이 달 행사에 있는 것 + 이미 선택한 것(다른 달에서 고른 장르도 해제할 수 있게)
  // 자유 태그(프로세카 등)는 제외. 선택 상태는 페이지(YearEndTree)가 들고 있어 달을 바꿔도 유지
  const genres = useMemo(() => {
    const present = new Set(events.flatMap((e) => toArray(e.genre)));
    return GENRES.filter((g) => present.has(g) || selectedGenres.includes(g));
  }, [events, selectedGenres]);

  const filtered = useMemo(() => {
    const list = events.filter(
      (e) =>
        matchesKeyword(e, keyword) &&
        (selectedGenres.includes("all") || toArray(e.genre).some((g) => selectedGenres.includes(g))),
    );
    if (!attendedIds?.size) return list;
    // 다녀온 행사를 위로 (각 그룹 안에서는 기존 날짜순 유지)
    return [...list.filter((e) => attendedIds.has(e.id)), ...list.filter((e) => !attendedIds.has(e.id))];
  }, [events, keyword, attendedIds, selectedGenres]);

  const backdropProps = useBackdropClose(onClose);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      {...backdropProps}
    >
      <div
        className="w-full sm:max-w-lg bg-white dark:bg-gray-900 rounded-t-2xl sm:rounded-2xl shadow-xl flex flex-col h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">
            {month}월의 행사 고르기
          </h2>
          <div className="flex items-center gap-1">
            <button
              aria-label="닫기"
              onClick={onClose}
              className="p-1 rounded-full text-gray-500 active:bg-gray-100 mouse:hover:bg-gray-100 dark:active:bg-gray-800 dark:mouse:hover:bg-gray-800 transition-colors"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800">
          <div className="relative">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="행사명, 장소 검색..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500 transition-colors"
            />
          </div>
          {genres.length > 1 && (
            <div className="flex gap-1.5 mt-2.5 -mx-4 px-4 overflow-x-auto [&::-webkit-scrollbar]:hidden scrollbar-none">
              {["all", ...genres].map((genre) => (
                <button
                  key={genre}
                  type="button"
                  onClick={() => onToggleGenre(genre)}
                  className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                    selectedGenres.includes(genre)
                      ? "bg-indigo-600 text-white"
                      : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 active:bg-gray-200 mouse:hover:bg-gray-200 dark:active:bg-gray-700 dark:mouse:hover:bg-gray-700"
                  }`}
                >
                  {genre === "all" ? "전체" : genre}
                </button>
              ))}
            </div>
          )}
        </div>

        <EventPickerList
          events={filtered}
          isSelected={(id) => id === selectedId}
          onPick={onPick}
          hintIds={attendedIds}
          emptyText={
            loading
              ? "불러오는 중..."
              : keyword.trim()
                ? "검색 결과가 없습니다."
                : !selectedGenres.includes("all")
                  ? "선택한 장르의 행사가 없어요."
                  : "이 달에는 고를 수 있는 행사가 없어요."
          }
        />
      </div>
    </div>
  );
}
