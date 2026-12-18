import { createContext, useContext } from "react";
import { useYearEventDataSource } from "../hooks/useYearEventData";

const EventDataContext = createContext(undefined);

// 이벤트 데이터(현재 연도 실시간 리스너 + 과거 연도 캐시)를 앱 전체가 공유
export const EventDataProvider = ({ children }) => {
    const value = useYearEventDataSource();

    return (
        <EventDataContext.Provider value={value}>
            {children}
        </EventDataContext.Provider>
    );
};

export const useYearEventData = () => {
    const context = useContext(EventDataContext);
    if (context === undefined) {
        throw new Error("useYearEventData must be used within an EventDataProvider");
    }
    return context;
};
