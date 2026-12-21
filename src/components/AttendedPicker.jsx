import { useState, useMemo } from "react";
import { ref, set } from "firebase/database";
import { XMarkIcon, MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { database } from "../config/firebase";
import { sortByDateTime, toKSTDate, kstDateStr } from "../utils/dateUtils";
import { useScrollLock } from "../hooks/useScrollLock";
import { useBackdropClose } from "../hooks/useBackdropClose";
import { EventPickerList } from "./EventPickerList";
import { matchesKeyword } from "../utils/eventFormUtils";

const QUARTERS = [
  { key: "all", label: "전체" },
  { key: "Q1", label: "1분기" },
  { key: "Q2", label: "2분기" },
  { key: "Q3", label: "3분기" },
  { key: "Q4", label: "4분기" },
];

const getQuarter = (dateStr) => {
  const month = toKSTDate(dateStr).getUTCMonth();
  if (month <= 2) return "Q1";
  if (month <= 5) return "Q2";
  if (month <= 8) return "Q3";
  return "Q4";
};

export function AttendedPicker({ user, allEvents, likes, onClose, knownYears = [], loadedYears = new Set(), loadingYears = new Set(), onYearLoad }) {
  useScrollLock(true);
  const todayKST = useMemo(() => kstDateStr(new Date()), []);

  const pastEvents = useMemo(
    () =>
      (allEvents || [])
        .filter((e) => kstDateStr(e.schedule) < todayKST)
        .sort((a, b) => sortByDateTime(a, b, true)),
    [allEvents, todayKST],
  );

  const currentYear = toKSTDate(new Date()).getUTCFullYear();
  const defaultYear = knownYears.includes(currentYear)
    ? currentYear
    : knownYears[0] ?? currentYear;

  const [keyword, setKeyword] = useState("");
  const [selectedYear, setSelectedYear] = useState(defaultYear);
  const [selectedQuarter, setSelectedQuarter] = useState("all");

  const activeQuarters = useMemo(() => {
    const quarters = new Set(
      pastEvents
        .filter((e) => toKSTDate(e.schedule).getUTCFullYear() === selectedYear)
        .map((e) => getQuarter(e.schedule)),
    );
    return quarters;
  }, [pastEvents, selectedYear]);

  const attendedIds = useMemo(() => {
    if (!likes) return new Set();
    return new Set(
      Object.entries(likes)
        .filter(([, v]) => v === "attended")
        .map(([k]) => k),
    );
  }, [likes]);

  const filtered = useMemo(() => {
    if (keyword.trim()) {
      return pastEvents.filter((e) => matchesKeyword(e, keyword));
    }
    return pastEvents.filter((e) => {
      const year = toKSTDate(e.schedule).getUTCFullYear();
      if (year !== selectedYear) return false;
      if (selectedQuarter !== "all" && getQuarter(e.schedule) !== selectedQuarter)
        return false;
      return true;
    });
  }, [pastEvents, keyword, selectedYear, selectedQuarter]);

  const toggle = async (eventId) => {
    const value = attendedIds.has(eventId) ? null : "attended";
    await set(ref(database, `likes/${user.uid}/${eventId}`), value);
  };

  const isSearching = keyword.trim().length > 0;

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
        <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">
            다녀온 행사 추가
          </h2>
          <button
            aria-label="닫기"
            onClick={onClose}
            className="p-1 rounded-full text-gray-500 active:bg-gray-100 mouse:hover:bg-gray-100 dark:active:bg-gray-800 dark:mouse:hover:bg-gray-800 transition-colors"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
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
              autoFocus
              className="w-full pl-9 pr-4 py-2 text-sm bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500 transition-colors"
            />
          </div>
        </div>

        {/* Year + Quarter filters (hidden while searching) */}
        {!isSearching && (
          <div className="px-4 pt-3 pb-2 space-y-2 border-b border-gray-100 dark:border-gray-800">
            {/* Year */}
            <div className="flex gap-1.5 overflow-x-auto pb-0.5 [&::-webkit-scrollbar]:hidden scrollbar-none">
              {knownYears.map((year) => (
                <button
                  key={year}
                  onClick={() => {
                    setSelectedYear(year);
                    setSelectedQuarter("all");
                    if (!loadedYears.has(year)) onYearLoad?.(year);
                  }}
                  className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                    selectedYear === year
                      ? "bg-indigo-600 text-white"
                      : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 active:bg-gray-200 mouse:hover:bg-gray-200 dark:active:bg-gray-700 dark:mouse:hover:bg-gray-700"
                  }`}
                >
                  {year}년
                </button>
              ))}
            </div>
            {/* Quarter */}
            <div className="flex gap-1.5">
              {QUARTERS.map(({ key, label }) => {
                const disabled = key !== "all" && !activeQuarters.has(key);
                return (
                  <button
                    key={key}
                    onClick={() => !disabled && setSelectedQuarter(key)}
                    disabled={disabled}
                    className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                      disabled
                        ? "bg-gray-100 dark:bg-gray-800 text-gray-300 dark:text-gray-600 cursor-not-allowed"
                        : selectedQuarter === key
                          ? "bg-gray-700 dark:bg-gray-200 text-white dark:text-gray-900"
                          : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 active:bg-gray-200 mouse:hover:bg-gray-200 dark:active:bg-gray-700 dark:mouse:hover:bg-gray-700"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* List */}
        <EventPickerList
          events={filtered}
          isSelected={(id) => attendedIds.has(id)}
          onPick={(event) => toggle(event.id)}
          emptyText={
            loadingYears.has(selectedYear)
              ? "불러오는 중..."
              : isSearching
                ? "검색 결과가 없습니다."
                : "해당 기간에 행사가 없습니다."
          }
        />
      </div>
    </div>
  );
}
