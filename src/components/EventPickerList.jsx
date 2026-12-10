import { CheckIcon, PlusIcon } from "@heroicons/react/24/outline";
import { ImageWithSkeleton } from "./common/ImageWithSkeleton";
import { GenreTag } from "./common/GenreTag";
import { formatDate } from "../utils/dateUtils";
import { toThumbUrl } from "../utils/imageUtils";

/** 썸네일·날짜·행사명·장르 + 선택 표시 리스트. hintIds는 '다녀온 행사' 배지 */
export function EventPickerList({
  events,
  isSelected,
  onPick,
  emptyText,
  hintIds,
}) {
  return (
    <div className="overflow-y-auto flex-1 px-4 py-3 space-y-2">
      {events.map((event) => {
        const selected = isSelected(event.id);
        return (
          <button
            key={event.id}
            onClick={() => onPick(event)}
            className={`w-full flex items-center gap-3 p-3 rounded-xl text-left transition-colors ${
              selected
                ? "bg-indigo-50 dark:bg-indigo-950/40"
                : "bg-gray-50 dark:bg-gray-800 active:bg-gray-100 mouse:hover:bg-gray-100 dark:active:bg-gray-700 dark:mouse:hover:bg-gray-700"
            }`}
          >
            {event.img_url ? (
              <ImageWithSkeleton
                src={toThumbUrl(event.img_url)}
                fallbackSrc={event.img_url}
                alt={event.event_name}
                wrapperClassName="w-10 h-10 rounded-full shrink-0"
                imgClassName="object-cover w-full h-full"
              />
            ) : (
              <img
                src="./dummy.svg"
                alt={event.event_name}
                className="w-10 h-10 rounded-full object-cover shrink-0"
              />
            )}
            <div className="flex-1 min-w-0">
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {formatDate(event.schedule)}
                {hintIds?.has(event.id) && (
                  <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
                    다녀온 행사
                  </span>
                )}
              </p>
              <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                {event.event_name}
              </p>
              <GenreTag genre={event.genre} />
            </div>
            <div
              className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                selected
                  ? "bg-indigo-600"
                  : "border-2 border-gray-300 dark:border-gray-600"
              }`}
            >
              {selected ? (
                <CheckIcon className="w-3.5 h-3.5 text-white" />
              ) : (
                <PlusIcon className="w-3 h-3 text-gray-400" />
              )}
            </div>
          </button>
        );
      })}
      {events.length === 0 && (
        <p className="text-center text-sm text-gray-400 dark:text-gray-600 py-8">
          {emptyText}
        </p>
      )}
    </div>
  );
}
