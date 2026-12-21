import { useScrollLock } from "../../hooks/useScrollLock";
import { useBackdropClose } from "../../hooks/useBackdropClose";

export function ModalShell({
    onClose,
    zIndex = 50,
    maxHeight = "calc(100dvh - 8rem)",
    // 대화상자 이름 (AI 에이전트·화면 낭독기)
    label,
    children,
}) {
    useScrollLock(true);
    const backdropProps = useBackdropClose(onClose);
    return (
        <div
            style={{ zIndex }}
            className="fixed inset-0 flex items-start justify-center p-4 sm:p-6 sm:items-center bg-black/50 backdrop-blur-xs overflow-y-auto"
            {...backdropProps}
        >
            <div
                style={{ maxHeight }}
                role="dialog"
                aria-modal="true"
                aria-label={label}
                className="relative w-full max-w-2xl my-4 sm:my-0 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200/70 dark:border-gray-800 shadow-2xl flex flex-col overflow-hidden"
                onClick={e => e.stopPropagation()}
            >
                {children}
            </div>
        </div>
    );
}

export function ModalCloseButton({ onClick }) {
    return (
        <button
            aria-label="닫기"
            type="button"
            onClick={onClick}
            className="p-1.5 rounded-full text-gray-400 active:text-gray-600 mouse:hover:text-gray-600 dark:active:text-gray-200 dark:mouse:hover:text-gray-200 active:bg-gray-100 mouse:hover:bg-gray-100 dark:active:bg-gray-800 dark:mouse:hover:bg-gray-800 transition-colors"
        >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
        </button>
    );
}
