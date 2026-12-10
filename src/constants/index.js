export const RESERVED_NICKNAMES = [
  // 영문
  "admin",
  "owner",
  "mod",
  "moderator",
  "staff",
  "official",
  "ankr",
  "system",
  "support",
  // 국문
  "관리자",
  "운영자",
  "어드민",
  "오너",
  "스태프",
  "공식",
  "시스템",
  "운영팀",
  "으느크르",
  "아니쿠라",
];

// 연말 트리 이벤트 대상 연도 (/tree)
export const TREE_YEAR = 2026;

export const RESERVED_SLUGS = [
  // 고정 페이지 경로
  "tree2026",
  // 역할/브랜드
  "admin",
  "owner",
  "mod",
  "moderator",
  "staff",
  "official",
  "ankr",
  // 시스템 경로
  "event",
  "api",
  "app",
  "www",
  "mail",
  "info",
  "support",
  "help",
  "about",
  "privacy",
  "terms",
  "settings",
  "config",
  "setup",
  "home",
  "index",
  "login",
  "logout",
  "register",
  "signup",
  "user",
  "account",
  "profile",
  "delete",
  "remove",
];

// Cloudflare Worker (R2 ankr-assets 프록시)
export const ASSETS_BASE_URL = "https://ankr-assets.ankr-web-official.workers.dev";

export const FORM_URL =
  "https://docs.google.com/forms/u/0/d/e/1FAIpQLScfgviSghF4mRqCmqCZr2M6X8fpd70T6s8j62OhgdlwY6590Q/formResponse";

export const DAYS = ["일", "월", "화", "수", "목", "금", "토"];

export const TIME_TYPES = {
  DAY: "☀️",
  NIGHT: "🌙",
};

export const TIME_THRESHOLDS = {
  DAY_START: 6,
  DAY_END: 18,
};

export const GENRE_HOVER_COLORS = {
  원곡: "hover:bg-blue-100 dark:hover:bg-blue-900/40 hover:text-blue-700 dark:hover:text-blue-300 hover:border-blue-300 dark:hover:border-blue-700",
  우치이베:
    "hover:bg-purple-100 dark:hover:bg-purple-900/40 hover:text-purple-700 dark:hover:text-purple-300 hover:border-purple-300 dark:hover:border-purple-700",
  랜플댄:
    "hover:bg-cyan-100 dark:hover:bg-cyan-900/40 hover:text-cyan-700 dark:hover:text-cyan-300 hover:border-cyan-300 dark:hover:border-cyan-700",
  리믹스:
    "hover:bg-green-100 dark:hover:bg-green-900/40 hover:text-green-700 dark:hover:text-green-300 hover:border-green-300 dark:hover:border-green-700",
  전자음악:
    "hover:bg-yellow-100 dark:hover:bg-yellow-900/40 hover:text-yellow-700 dark:hover:text-yellow-300 hover:border-yellow-300 dark:hover:border-yellow-700",
  동인음악:
    "hover:bg-pink-100 dark:hover:bg-pink-900/40 hover:text-pink-700 dark:hover:text-pink-300 hover:border-pink-300 dark:hover:border-pink-700",
  리듬게임:
    "hover:bg-red-100 dark:hover:bg-red-900/40 hover:text-red-700 dark:hover:text-red-300 hover:border-red-300 dark:hover:border-red-700",
  보컬로이드:
    "hover:bg-violet-100 dark:hover:bg-violet-900/40 hover:text-violet-700 dark:hover:text-violet-300 hover:border-violet-300 dark:hover:border-violet-700",
  코스프레:
    "hover:bg-lime-100 dark:hover:bg-lime-900/40 hover:text-lime-700 dark:hover:text-lime-300 hover:border-lime-300 dark:hover:border-lime-700",
  "Any Song (복합)":
    "hover:bg-orange-100 dark:hover:bg-orange-900/40 hover:text-orange-700 dark:hover:text-orange-300 hover:border-orange-300 dark:hover:border-orange-700",
  default: "hover:bg-gray-100 dark:hover:bg-gray-700 hover:border-gray-400",
};

export const GENRE_COLORS = {
  원곡: "bg-blue-200 dark:bg-blue-900 text-blue-900 dark:text-white",
  우치이베: "bg-purple-200 dark:bg-purple-900 text-purple-900 dark:text-white",
  랜플댄: "bg-cyan-200 dark:bg-cyan-900 text-cyan-900 dark:text-white",
  리믹스: "bg-green-200 dark:bg-green-900 text-green-900 dark:text-white",
  전자음악: "bg-yellow-200 dark:bg-yellow-900 text-yellow-900 dark:text-white",
  동인음악: "bg-pink-200 dark:bg-pink-900 text-pink-900 dark:text-white",
  리듬게임: "bg-red-200 dark:bg-red-900 text-red-900 dark:text-white",
  보컬로이드:
    "bg-violet-200 dark:bg-violet-900 text-violet-900 dark:text-white",
  코스프레: "bg-lime-200 dark:bg-lime-900 text-lime-900 dark:text-white",
  "Any Song (복합)":
    "bg-orange-200 dark:bg-orange-900 text-orange-900 dark:text-white",
  default: "bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-white",
};
