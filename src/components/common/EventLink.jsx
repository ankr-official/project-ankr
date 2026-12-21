// 이벤트 상세로 가는 실제 링크 (<a href="/event/rowN">)
// - AI 에이전트·화면 낭독기·키보드가 "이벤트 링크"로 인식하고 주소를 바로 따라갈 수 있게
// - 일반 클릭은 기본 이동을 막고 부모(카드·행)의 onClick으로 버블링 → 기존처럼 SPA 모달 열기
// - Ctrl/Cmd/Shift 클릭은 브라우저 기본 동작(새 탭·새 창)에 맡기고 모달은 열지 않음
export const EventLink = ({ eventId, className = "", children }) => (
  <a
    href={`/event/${eventId}`}
    onClick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        e.stopPropagation();
        return;
      }
      e.preventDefault();
    }}
    className={`text-inherit [font-weight:inherit] ${className}`}
  >
    {children}
  </a>
);
