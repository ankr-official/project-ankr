import { formatDate } from "../../utils/dateUtils";
import { GenreTag } from "../common/GenreTag";
import { LocationLink } from "../common/LocationLink";
import { HeartButton } from "../common/HeartButton";
import { DesktopGenreFilter } from "./DesktopGenreFilter";
import { MobileGenreFilter } from "./MobileGenreFilter";
import { EventCard } from "./EventCard";
import { ImageWithSkeleton } from "../common/ImageWithSkeleton";
import { toThumbUrl } from "../../utils/imageUtils";
import { EventLink } from "../common/EventLink";

export const EventTable = ({
  events,
  className = "",
  onEventSelect,
  selectedGenres,
  onGenreChange,
  // 표 이름 (AI 에이전트·화면 낭독기: "예정된 이벤트" / "지난 이벤트")
  label = "이벤트 목록",
}) => {
  return (
    <div className={`relative rounded-lg shadow-none lg:shadow-sm ${className}`}>
      {/* Desktop Table View */}
      <div className="hidden overflow-x-auto w-full lg:block">
        <table aria-label={label} className="min-w-full table-auto min-h-fit">
          <thead className="bg-gray-200 dark:bg-gray-900 transition-colors">
            <tr className="[&>th]:px-6 [&>th]:py-3 [&>th]:text-center [&>th]:text-md [&>th]:font-semibold [&>th]:text-gray-700 dark:[&>th]:text-gray-300 [&>th]:h-12">
              <th>일정</th>
              <th className="w-[35%]">이벤트명</th>
              <th className="w-[20%]">
                <DesktopGenreFilter
                  selectedGenres={selectedGenres}
                  onGenreChange={onGenreChange}
                />
              </th>
              <th className="w-[20%]">장소</th>
              <th className="hidden xl:table-cell w-20 min-w-16 whitespace-nowrap">관심</th>
            </tr>
          </thead>
          <tbody className="bg-gray-100 dark:bg-gray-800 divide-y divide-gray-300 dark:divide-gray-700 transition-colors">
            {events.length > 0 ? (
              events.map((item) => (
                <tr
                  key={item.id}
                  onClick={() => onEventSelect(item)}
                  className="[&>td]:align-middle cursor-pointer active:bg-gray-200 mouse:hover:bg-gray-200 dark:active:bg-gray-700 dark:mouse:hover:bg-gray-700 [&>td]:text-sm [&>td]:font-medium [&>td]:text-gray-700 dark:[&>td]:text-gray-300 [&>td]:whitespace-nowrap [&>td]:py-4 [&>td]:px-6 transition-colors"
                >
                  <td>{formatDate(item.schedule, item.time_entrance || item.time_start)}</td>
                  <td className="w-[35%]">
                    <div className="flex items-center">
                      {/* 썸네일은 바로 옆 이벤트명과 중복이라 장식 처리(alt="") */}
                      {item.img_url ? (
                        <ImageWithSkeleton
                          src={toThumbUrl(item.img_url)}
                          fallbackSrc={item.img_url}
                          alt=""
                          wrapperClassName="h-[50px] w-[50px] shrink-0 rounded-full mr-3"
                          imgClassName="object-cover w-full h-full"
                        />
                      ) : (
                        <img
                          src="./dummy.svg"
                          alt=""
                          loading="lazy"
                          className="h-[50px] w-[50px] max-w-[50px] rounded-full mr-3 object-cover"
                        />
                      )}
                      <div className="overflow-hidden text-left whitespace-nowrap text-ellipsis max-w-[30vw]">
                        <EventLink eventId={item.id}>{item.event_name}</EventLink>
                      </div>
                    </div>
                  </td>
                  <td className="w-[20%]">
                    <GenreTag genre={item.genre} />
                  </td>
                  <td className="w-[20%] overflow-hidden">
                    <LocationLink
                      location={item.location}
                      onClick={(e) => e.stopPropagation()}
                    />
                  </td>
                  <td className="hidden xl:table-cell">
                    <div className="flex justify-center">
                      <HeartButton
                        eventId={item.id}
                        eventDate={item.schedule}
                        eventName={item.event_name}
                      />
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan="5"
                  className="py-8 text-center text-gray-600 dark:text-gray-400 transition-colors"
                >
                  선택한 장르의 이벤트가 존재하지 않습니다.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Card View */}
      <div className="grid grid-cols-1 gap-4 lg:hidden">
        {/* Mobile Genre Filter */}
        <MobileGenreFilter
          selectedGenres={selectedGenres}
          onGenreChange={onGenreChange}
        />

        {/* Event Cards */}
        {events.length > 0 ? (
          events.map((item) => (
            <EventCard
              key={item.id}
              event={item}
              onEventSelect={onEventSelect}
            />
          ))
        ) : (
          <div className="p-8 text-center text-gray-600 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 rounded-lg transition-colors">
            선택한 장르의 이벤트가 존재하지 않습니다.
          </div>
        )}
      </div>
    </div>
  );
};
