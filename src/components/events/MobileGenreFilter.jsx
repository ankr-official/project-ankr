import { GENRE_COLORS } from "../../constants";

export const MobileGenreFilter = ({ selectedGenres, onGenreChange }) => {
  return (
    <div className="sticky top-0 z-10 p-2 bg-gray-300/50 dark:bg-gray-900/50 rounded-lg shadow-md backdrop-blur-xs">
      <div role="group" aria-label="장르 필터" className="flex flex-wrap gap-2">
        {[
          "all",
          ...Object.keys(GENRE_COLORS).filter((genre) => genre !== "default"),
        ].map((genre) => (
          <button
            key={genre}
            onClick={() => onGenreChange(genre)}
            aria-pressed={selectedGenres.includes(genre)}
            className={`px-3 py-1 text-sm font-medium rounded-full transition-colors ${
              selectedGenres.includes(genre)
                ? "bg-indigo-600 text-white"
                : "bg-gray-300 dark:bg-gray-800 text-black dark:text-white lg:active:bg-gray-500 dark:lg:active:bg-gray-700"
            }`}
          >
            {genre === "all" ? "전체" : genre}
          </button>
        ))}
      </div>
    </div>
  );
};
