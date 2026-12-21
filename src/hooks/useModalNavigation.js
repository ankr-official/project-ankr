import { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router";
import { ref, get } from "firebase/database";
import { database } from "../config/firebase";

export const useModalNavigation = (data, { knownYears = [], loadedYears, metaLoaded, loading } = {}) => {
    const [selectedItem, setSelectedItem] = useState(null);
    // 미로드 연도에서 단건 조회한 결과 { id, item | null }
    const [remoteItem, setRemoteItem] = useState(null);
    const lookedUpIdRef = useRef(null);
    const navigate = useNavigate();
    const location = useLocation();

    const eventId = location.pathname.match(/^\/event\/(.+)/)?.[1] ?? null;

    // /event/:id 직접 접근: 로드된 데이터(현재 연도)에 없으면 미로드 연도에서 그 이벤트 하나만 조회
    // (연도 전체를 받으면 ~400KB 다운로드 + 파싱으로 모바일 LCP·INP 악화)
    useEffect(() => {
        if (!eventId || loading || !metaLoaded) return;
        if (data.some((d) => d.id === eventId)) return;
        if (lookedUpIdRef.current === eventId) return;
        lookedUpIdRef.current = eventId;

        const years = knownYears.filter((y) => !loadedYears?.has(y));
        Promise.all(
            years.map((y) =>
                get(ref(database, `data_v3/${y}/${eventId}`))
                    .then((snap) => (snap.exists() ? { id: eventId, ...snap.val() } : null))
                    .catch(() => null),
            ),
        ).then((results) => {
            setRemoteItem({ id: eventId, item: results.find(Boolean) || null });
        });
    }, [eventId, loading, metaLoaded, data, knownYears, loadedYears]);

    // 데이터 갱신마다 이벤트 탐색 (로드된 데이터 우선, 없으면 단건 조회 결과)
    useEffect(() => {
        if (!eventId) {
            setSelectedItem(null);
            return;
        }
        if (loading || !metaLoaded) return;

        const remote = remoteItem?.id === eventId ? remoteItem : null;
        const item = data.find((d) => d.id === eventId) || remote?.item || null;
        if (item?.confirm) {
            setSelectedItem(item);
            return;
        }

        // 찾았지만 미확정이거나, 단건 조회까지 끝났는데 없으면 잘못된 URL
        if (item || remote) {
            setSelectedItem(null);
            navigate("/", { replace: true });
        }
    }, [eventId, data, remoteItem, loading, metaLoaded, navigate]);

    const handleModalOpen = item => {
        if (item.confirm) {
            setSelectedItem(item);
            navigate(`/event/${item.id}`, {
                replace: false,
                state: { modal: true },
                preventScrollReset: true,
            });
        }
    };

    const handleModalClose = () => {
        setSelectedItem(null);
        if (location.state?.modal) {
            navigate(-1);
        } else {
            navigate("/", { replace: true });
        }
    };

    return {
        selectedItem,
        handleModalOpen,
        handleModalClose,
    };
};
