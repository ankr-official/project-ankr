import { useState } from "react";
import { kstDateStr } from "../../utils/dateUtils";
import { HeartIcon } from "@heroicons/react/24/outline";
import { HeartIcon as HeartSolid } from "@heroicons/react/24/solid";
import { useAuth } from "../../contexts/AuthContext";
import { useLike } from "../../hooks/useLike";
import { useLoginDropdown } from "../../contexts/LoginDropdownContext";
import LoginDropdown from "../LoginDropdown";
import LikeConfirmModal from "../LikeConfirmModal";

export function HeartButton({
  eventId,
  eventDate,
  className = "",
  buttonClassName = "",
  label,
  // 목록처럼 버튼이 여러 개인 곳에서 어느 이벤트의 버튼인지 구분 (AI 에이전트·화면 낭독기)
  eventName,
}) {
  const { isLoggedIn } = useAuth();
  const { liked, toggle } = useLike(eventId);
  const { activeLoginId, openLoginDropdown, closeLoginDropdown } = useLoginDropdown();
  const loginId = `heart-${eventId}`;
  const showLogin = activeLoginId === loginId;
  const [showConfirm, setShowConfirm] = useState(false);

  const isPast = () => {
    if (!eventDate) return false;
    return kstDateStr(eventDate) < kstDateStr(new Date());
  };

  const handleClick = (e) => {
    e.stopPropagation();
    if (!isLoggedIn) {
      showLogin ? closeLoginDropdown() : openLoginDropdown(loginId);
      return;
    }
    if (liked) {
      toggle();
      return;
    }
    if (isPast()) {
      setShowConfirm(true);
      return;
    }
    toggle("liked");
  };

  return (
    <div className={className} onClick={(e) => e.stopPropagation()}>
      <div className="relative">
        <button
          onClick={handleClick}
          className={`group flex items-center justify-center p-0 ${buttonClassName}`}
          aria-label={`${eventName ? `${eventName} ` : ""}${liked ? "관심 행사 취소" : "관심 행사 등록"}`}
        >
          {liked ? (
            <HeartSolid className="w-6 h-6 text-red-500 lg:group-hover:scale-110 transition-transform" />
          ) : (
            <HeartIcon className="w-6 h-6 text-gray-300 dark:text-gray-500 lg:group-hover:scale-110 transition-transform" />
          )}
          {label && <span>{label}</span>}
        </button>
        {showLogin && (
          <LoginDropdown
            position="bottom"
            align="right"
            onClose={closeLoginDropdown}
          />
        )}
      </div>
      {showConfirm && (
        <LikeConfirmModal
          onAttended={() => {
            toggle("attended");
            setShowConfirm(false);
          }}
          onLiked={() => {
            toggle("liked");
            setShowConfirm(false);
          }}
          onClose={() => setShowConfirm(false)}
        />
      )}
    </div>
  );
}
