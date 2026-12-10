import { ArrowPathIcon } from "@heroicons/react/24/outline";
import { useScrollLock } from "../../hooks/useScrollLock";
import { useBackdropClose } from "../../hooks/useBackdropClose";

/** 연말 트리 초기화 확인 — 선택한 행사만 비우고 트리 색 등은 유지 */
export function TreeResetDialog({ onConfirm, onCancel }) {
  useScrollLock(true);
  const backdropProps = useBackdropClose(onCancel);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      {...backdropProps}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white dark:bg-gray-900 border border-gray-200/70 dark:border-gray-800 shadow-2xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div className="shrink-0 w-10 h-10 rounded-full bg-indigo-100 dark:bg-indigo-950/50 flex items-center justify-center">
            <ArrowPathIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="flex-1 text-left">
            <h3 className="font-bold text-gray-900 dark:text-white">트리 초기화</h3>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
              고른 행사를 모두 비울까요?
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 px-4 py-2.5 rounded-xl text-sm bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 active:bg-gray-200 mouse:hover:bg-gray-200 dark:active:bg-gray-700 dark:mouse:hover:bg-gray-700 transition-colors"
          >
            취소
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 px-4 py-2.5 rounded-xl text-sm bg-indigo-600 active:bg-indigo-700 mouse:hover:bg-indigo-700 text-white font-medium transition-colors"
          >
            초기화
          </button>
        </div>
      </div>
    </div>
  );
}
