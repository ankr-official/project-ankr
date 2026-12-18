import { useState, useMemo, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router";
import { ref, remove, update, set, get } from "firebase/database";
import { toast } from "react-toastify";
import { database } from "../config/firebase";
import { useAuth } from "../contexts/AuthContext";
import { useYearEventData } from "../contexts/EventDataContext";
import { toArray, GENRES, needsImageCopy } from "../utils/eventFormUtils";
import { toKSTDate, kstDateStr } from "../utils/dateUtils";
import { uploadEventImage, uploadEventImageFromUrl } from "../utils/adminApi";
import EventEditModal from "../components/admin/EventEditModal";
import AdminHeader from "../components/admin/AdminHeader";
import AdminReportsTab from "../components/admin/AdminReportsTab";
import AdminEditRequestsTab from "../components/admin/AdminEditRequestsTab";
import AdminEventsTab from "../components/admin/AdminEventsTab";
import DeleteConfirmDialog from "../components/admin/DeleteConfirmDialog";
import AdminUsersTab from "../components/admin/AdminUsersTab";
import TabBar from "../components/admin/TabBar";

export default function Admin() {
  const navigate = useNavigate();
  const { role, user, signOut, loading: authLoading } = useAuth();
  const { allData: events, yearData, knownYears, loadedYears, loadingYears, loadYear, loading: dataLoading, updateLocalEvent, addLocalEvent, removeLocalEvent } = useYearEventData();

  // ── 모든 훅은 조건부 return 전에 선언 ──
  const [section, setSection] = useState("events");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("upcoming");

  const currentYear = toKSTDate(new Date()).getUTCFullYear();
  const pastYears = useMemo(() => knownYears.filter((y) => y < currentYear), [knownYears, currentYear]);
  const futureYears = useMemo(() => knownYears.filter((y) => y > currentYear), [knownYears, currentYear]);

  // 내년 이후 연도는 예정 이벤트라 항상 필요
  useEffect(() => {
    futureYears.forEach((y) => loadYear(y));
  }, [futureYears]);

  // 과거 연도 본 데이터는 종료·전체·수정 요청 탭에서만 받음 (용량 큼).
  // 이번 진입에서 처음 받을 때는 공유 캐시가 있어도 force로 새로 받음 (다른 관리자의 수정 반영)
  const needsPastYears = tab === "past" || tab === "all" || tab === "editRequests";
  const forcedYearsRef = useRef(new Set());
  useEffect(() => {
    if (!needsPastYears) return;
    pastYears.forEach((y) => {
      if (forcedYearsRef.current.has(y)) return;
      forcedYearsRef.current.add(y);
      loadYear(y, { force: true });
    });
  }, [needsPastYears, pastYears]);
  const pastYearsLoading = needsPastYears && pastYears.some((y) => !loadedYears.has(y) || loadingYears.has(y));

  // 과거 연도 이벤트 수는 shallow(키 목록만, 수 KB)로 미리 조회 — 종료·전체 탭 개수 표시용
  const [pastYearCounts, setPastYearCounts] = useState({});
  useEffect(() => {
    const dbUrl = import.meta.env.VITE_FIREBASE_DATABASE_URL;
    pastYears.forEach(async (y) => {
      try {
        const res = await fetch(`${dbUrl}/data_v3/${y}.json?shallow=true`);
        const keys = await res.json();
        setPastYearCounts((prev) => ({ ...prev, [y]: keys && typeof keys === "object" ? Object.keys(keys).length : 0 }));
      } catch {
        // 개수 표시만 빠짐
      }
    });
  }, [pastYears]);
  const [editingEvent, setEditingEvent] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const approvingReportIdRef = useRef(null);
  const maxSavedRowRef = useRef(null);
  const [reportsCount, setReportsCount] = useState(0);
  const [editRequestsCount, setEditRequestsCount] = useState(0);

  // 초기 카운트를 get()으로 한 번만 조회 (탭 뱃지 표시용)
  useEffect(() => {
    get(ref(database, "reports")).then((snap) => {
      setReportsCount(snap.exists() ? Object.keys(snap.val()).length : 0);
    }).catch(() => {});
    get(ref(database, "editRequests")).then((snap) => {
      setEditRequestsCount(snap.exists() ? Object.keys(snap.val()).length : 0);
    }).catch(() => {});
  }, []);

  const getEventTime = (e) =>
    e.time_start
      ? new Date(e.time_start)
      : new Date(kstDateStr(e.schedule) + "T00:00:00+09:00");

  const isEventPast = (e) => {
    if (e.time_start) return new Date(e.time_start) < new Date();
    const todayKST = toKSTDate(new Date()).toISOString().slice(0, 10);
    return kstDateStr(e.schedule) < todayKST;
  };

  const stats = useMemo(() => {
    const upcoming = events.filter((e) => !isEventPast(e) && e.confirm).length;
    // 미확정 수는 받아 둔 연도 기준 (과거 연도는 종료·전체 탭을 열어야 포함)
    const unconfirmed = events.filter((e) => !e.confirm).length;
    // 과거 연도: 받았으면 실제 개수, 아니면 shallow 개수
    const pastYearsTotal = pastYears.reduce(
      (sum, y) => sum + (loadedYears.has(y) ? (yearData[y] || []).length : (pastYearCounts[y] ?? 0)),
      0,
    );
    const recent = knownYears.filter((y) => y >= currentYear).flatMap((y) => yearData[y] || []);
    return {
      total: recent.length + pastYearsTotal,
      upcoming,
      past: recent.filter((e) => isEventPast(e)).length + pastYearsTotal,
      unconfirmed,
    };
  }, [events, yearData, knownYears, loadedYears, pastYears, pastYearCounts, currentYear]);

  const filteredEvents = useMemo(() => {
    let filtered = [...events];

    if (tab === "upcoming")
      filtered = filtered.filter((e) => !isEventPast(e));
    else if (tab === "past")
      filtered = filtered.filter((e) => isEventPast(e));
    else if (tab === "unconfirmed")
      filtered = filtered.filter((e) => !e.confirm);

    if (search.trim()) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (e) =>
          e.event_name?.toLowerCase().includes(q) ||
          e.location?.toLowerCase().includes(q) ||
          toArray(e.genre).some((g) => g.toLowerCase().includes(q)),
      );
    }

    return filtered.sort((a, b) =>
      tab === "upcoming"
        ? getEventTime(a) - getEventTime(b)
        : getEventTime(b) - getEventTime(a),
    );
  }, [events, tab, search]);

  useEffect(() => {
    if (tab === "reports" && reportsCount === 0) setTab("upcoming");
    if (tab === "editRequests" && editRequestsCount === 0) setTab("upcoming");
    if (tab === "unconfirmed" && stats.unconfirmed === 0) setTab("upcoming");
  }, [tab, reportsCount, editRequestsCount, stats.unconfirmed]);

  // ── 훅 선언 완료 후 조건부 early return ──
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-indigo-50/50 dark:bg-[#242424]">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  if (role !== "admin" && role !== "owner") {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-indigo-50/50 dark:bg-[#242424]">
        <div className="text-center space-y-4">
          <div className="text-4xl">🔒</div>
          <p className="text-gray-900 dark:text-white text-lg font-semibold">
            관리자 권한이 필요합니다
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            이 페이지는 관리자만 접근할 수 있습니다.
          </p>
          <Link
            to="/"
            className="inline-block px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium active:bg-indigo-700 mouse:hover:bg-indigo-700 transition-colors"
          >
            홈으로 돌아가기
          </Link>
        </div>
      </div>
    );
  }

  // ── 이벤트 핸들러 ──
  const handleToggleConfirm = async (event, e) => {
    e.stopPropagation();
    try {
      const year = toKSTDate(event.schedule).getUTCFullYear();
      const newConfirm = !event.confirm;
      const patch = { confirm: newConfirm, updated_at: new Date().toISOString() };
      await update(ref(database, `data_v3/${year}/${event.id}`), patch);
      updateLocalEvent(year, event.id, patch);
    } catch {
      toast.error("변경 중 오류가 발생했습니다.");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const year = toKSTDate(deleteTarget.schedule).getUTCFullYear();
      await remove(ref(database, `data_v3/${year}/${deleteTarget.id}`));
      removeLocalEvent(year, deleteTarget.id);
      toast.success("이벤트가 삭제되었습니다.");
      setDeleteTarget(null);
    } catch {
      toast.error("삭제 중 오류가 발생했습니다.");
    } finally {
      setIsDeleting(false);
    }
  };

  // DB write 전에 호출. 파일 업로드 실패 → 저장 중단 / 외부 URL 복사 실패 → 원본 URL로 저장
  const uploadImageIfNeeded = async (imageFile, year, rowId, data) => {
    if (!imageFile) {
      if (!needsImageCopy(data.img_url, editingEvent?.img_url, !editingEvent?.id)) return true;
      try {
        data.img_url = await uploadEventImageFromUrl(year, rowId, data.img_url);
      } catch (err) {
        console.error("이미지 URL R2 저장 실패:", err);
        toast.warn("이미지를 R2에 저장하지 못해 원본 URL로 저장했습니다.");
      }
      return true;
    }
    try {
      data.img_url = await uploadEventImage(year, rowId, imageFile);
      return true;
    } catch (err) {
      console.error("이미지 업로드 실패:", err);
      toast.error("이미지 업로드 중 오류가 발생했습니다.");
      return false;
    }
  };

  const handleSave = async (eventData, imageFile = null) => {
    const { id, ...data } = eventData;
    data.updated_at = new Date().toISOString(); // sitemap lastmod용 실제 수정 시각
    setIsSaving(true);
    try {
      if (id) {
        const newYear = toKSTDate(data.schedule).getUTCFullYear();
        const oldYear = toKSTDate(editingEvent.schedule).getUTCFullYear();
        if (!(await uploadImageIfNeeded(imageFile, newYear, id, data))) return;
        if (newYear !== oldYear) {
          await set(ref(database, `data_v3/${newYear}/${id}`), data);
          await remove(ref(database, `data_v3/${oldYear}/${id}`));
          removeLocalEvent(oldYear, id);
          addLocalEvent(newYear, id, data);
        } else {
          await update(ref(database, `data_v3/${newYear}/${id}`), data);
          updateLocalEvent(newYear, id, data);
        }
        toast.success("이벤트가 수정되었습니다.");
      } else {
        const year = toKSTDate(data.schedule).getUTCFullYear();
        const dbUrl = import.meta.env.VITE_FIREBASE_DATABASE_URL;
        const maxes = await Promise.all(
          knownYears.map(async (yr) => {
            try {
              const res = await fetch(`${dbUrl}/data_v3/${yr}.json?shallow=true`);
              const keys = await res.json();
              if (!keys || typeof keys !== "object") return 0;
              return Object.keys(keys).reduce((m, k) => {
                const match = k.match(/^row(\d+)$/);
                return match ? Math.max(m, parseInt(match[1], 10)) : m;
              }, 0);
            } catch { return 0; }
          })
        );
        const maxRow = Math.max(0, ...maxes, maxSavedRowRef.current ?? 0);
        const newId = `row${maxRow + 1}`;
        maxSavedRowRef.current = maxRow + 1;
        if (!(await uploadImageIfNeeded(imageFile, year, newId, data))) return;
        await set(ref(database, `data_v3/${year}/${newId}`), data);
        addLocalEvent(year, newId, data);
        if (!knownYears.includes(year)) {
          const updatedYears = [...knownYears, year].sort((a, b) => b - a);
          await set(ref(database, "data_v3/meta/years"), updatedYears);
        }
        if (approvingReportIdRef.current) {
          await remove(ref(database, `reports/${approvingReportIdRef.current}`));
          toast.success("제보가 승인되어 이벤트로 등록되었습니다.");
        } else {
          toast.success("이벤트가 추가되었습니다.");
        }
      }
      setEditingEvent(null);
      approvingReportIdRef.current = null;
    } catch {
      toast.error("저장 중 오류가 발생했습니다.");
    } finally {
      setIsSaving(false);
    }
  };

  // 기존 이벤트 내용으로 '추가' 모달 열기 — 저장 전엔 아무것도 기록하지 않음. 이미지는 저장 시 새 경로로 복사
  const handleDuplicate = (event) => {
    // eslint-disable-next-line no-unused-vars
    const { id, views, request_time, ...rest } = event;
    // 표출 여부는 복사하지 않음 — 복제본은 날짜 등을 고친 뒤 직접 표출하도록 기본 숨김
    setEditingEvent({ ...rest, confirm: false, _duplicate: true });
  };

  const handleApproveReport = (report) => {
    const { id, submittedAt, submittedBy, ...data } = report;
    approvingReportIdRef.current = id;
    setEditingEvent({ ...data, confirm: false });
  };

  const tabs = [
    { key: "all", label: "전체", count: stats.total },
    reportsCount > 0 && {
      key: "reports",
      label: "제보",
      count: reportsCount,
    },
    editRequestsCount > 0 && {
      key: "editRequests",
      label: "수정요청",
      count: editRequestsCount,
    },
    stats.unconfirmed > 0 && {
      key: "unconfirmed",
      label: "미표출",
      count: stats.unconfirmed,
    },
    { key: "upcoming", label: "예정", count: stats.upcoming },
    { key: "past", label: "종료", count: stats.past },
  ].filter(Boolean);

  return (
    <div className="min-h-screen bg-indigo-50/50 dark:bg-[#242424] transition-colors">
      <AdminHeader user={user} signOut={signOut} navigate={navigate} />

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-5">
        {/* Section selector */}
        <div className="flex gap-1 p-1 rounded-xl w-full sm:w-fit bg-gray-200/60 dark:bg-gray-800/60">
          <button
            onClick={() => setSection("events")}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              section === "events"
                ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-xs"
                : "text-gray-600 dark:text-gray-400 active:text-gray-800 mouse:hover:text-gray-800 dark:active:text-gray-200 dark:mouse:hover:text-gray-200"
            }`}
          >
            <svg
              className="w-4 h-4 shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
            이벤트
          </button>
          <button
            onClick={() => setSection("users")}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              section === "users"
                ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-xs"
                : "text-gray-600 dark:text-gray-400 active:text-gray-800 mouse:hover:text-gray-800 dark:active:text-gray-200 dark:mouse:hover:text-gray-200"
            }`}
          >
            <svg
              className="w-4 h-4 shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
              />
            </svg>
            회원
          </button>
        </div>

        {section === "users" ? (
          <AdminUsersTab currentUid={user?.uid} currentRole={role} />
        ) : (
          <>
            {/* Tabs */}
            <TabBar tabs={tabs} active={tab} onChange={setTab} />

            {/* Search + Add button */}
            <div className="flex items-center gap-2">
              <div
                className={`relative flex-1 h-10 ${tab === "reports" || tab === "editRequests" ? "hidden" : ""}`}
              >
                <svg
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="이벤트명, 장소, 장르 검색..."
                  className="w-full h-full pl-9 pr-9 rounded-xl bg-white dark:bg-gray-800 border border-gray-300/70 dark:border-gray-700 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
                />
                {search && (
                  <button
                    onClick={() => setSearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 active:text-gray-600 mouse:hover:text-gray-600 dark:active:text-gray-200 dark:mouse:hover:text-gray-200"
                  >
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  </button>
                )}
              </div>

              <button
                onClick={() => setEditingEvent({})}
                className="shrink-0 h-10 inline-flex items-center gap-1.5 px-3 sm:px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-sm font-medium transition-colors shadow-xs"
              >
                <svg
                  className="w-4 h-4 shrink-0"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 4v16m8-8H4"
                  />
                </svg>
                <span className="hidden sm:inline">이벤트 추가</span>
                <span className="sm:hidden">추가</span>
              </button>
            </div>

            {/* Content */}
            {tab === "reports" ? (
              <AdminReportsTab
                onApprove={handleApproveReport}
                onCountChange={setReportsCount}
              />
            ) : tab === "editRequests" ? (
              <AdminEditRequestsTab
                events={events}
                onCountChange={setEditRequestsCount}
              />
            ) : (
              <AdminEventsTab
                filteredEvents={filteredEvents}
                dataLoading={dataLoading || pastYearsLoading}
                search={search}
                onClearSearch={() => setSearch("")}
                onEdit={setEditingEvent}
                onDuplicate={handleDuplicate}
                onDelete={setDeleteTarget}
                onToggleConfirm={handleToggleConfirm}
              />
            )}
          </>
        )}
      </main>

      {editingEvent !== null && (
        <EventEditModal
          event={editingEvent}
          onSave={handleSave}
          onClose={() => {
            setEditingEvent(null);
            approvingReportIdRef.current = null;
          }}
          isSaving={isSaving}
          locationSuggestions={[
            ...new Set(events.map((e) => e.location).filter(Boolean)),
          ].sort()}
          eventNameSuggestions={[
            ...new Set(events.map((e) => e.event_name).filter(Boolean)),
          ].sort()}
          genreSuggestions={[
            ...new Set(
              events
                .flatMap((e) => toArray(e.genre))
                .filter((g) => g && !GENRES.includes(g)),
            ),
          ]}
        />
      )}

      <DeleteConfirmDialog
        target={deleteTarget}
        isDeleting={isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
