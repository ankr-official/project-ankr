import { GENRE_COLORS, ASSETS_BASE_URL } from "../constants";
import { toKSTDate } from "./dateUtils";

export const GENRES = Object.keys(GENRE_COLORS).filter(g => g !== "default");

export const inputClass =
    "w-full px-3 py-2 rounded-lg text-sm bg-white dark:bg-gray-800 border border-gray-300/70 dark:border-gray-700 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors appearance-none";

export const isoToTime = iso => {
    if (!iso) return "";
    try {
        const kst = toKSTDate(iso);
        if (isNaN(kst)) return "";
        const pad = n => String(n).padStart(2, "0");
        return `${pad(kst.getUTCHours())}:${pad(kst.getUTCMinutes())}`;
    } catch {
        return "";
    }
};

export const isoToLocal = iso => {
    if (!iso) return "";
    try {
        const kst = toKSTDate(iso);
        if (isNaN(kst)) return iso.slice(0, 10);
        const pad = n => String(n).padStart(2, "0");
        return `${kst.getUTCFullYear()}-${pad(kst.getUTCMonth() + 1)}-${pad(kst.getUTCDate())}`;
    } catch {
        return iso.slice(0, 10);
    }
};

export const sortGenres = (genres) =>
    [...genres].sort((a, b) => {
        const ia = GENRES.indexOf(a);
        const ib = GENRES.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return 0;
    });

export const toArray = val => {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    if (typeof val === "string")
        return val.split(",").map(s => s.trim()).filter(Boolean);
    return Object.values(val);
};

export const timeToISO = (timeVal, scheduleDateStr) => {
    if (!timeVal) return null;
    const datePart = scheduleDateStr?.slice(0, 10) || new Date(new Date().getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
    try {
        return new Date(`${datePart}T${timeVal}+09:00`).toISOString();
    } catch {
        return null;
    }
};

export const isValidUrl = url => {
    try {
        const u = new URL(url);
        return u.protocol === "http:" || u.protocol === "https:";
    } catch {
        return false;
    }
};

/** 저장 시 R2로 복사할 외부 이미지 URL인지: 비어있지 않고, Worker URL이 아니며, 원래 값에서 바뀐 경우 */
export const shouldMirrorImageUrl = (url, originalUrl) =>
    !!url && isValidUrl(url) && !url.startsWith(`${ASSETS_BASE_URL}/`) && url !== (originalUrl ?? "");

/** 저장 시 이미지를 R2(새 이벤트 경로)로 복사할지.
 *  신규(복제·제보 승인 포함): 유효한 URL이면 Worker URL이라도 전부 — 다른 이벤트 이미지 링크를 공유하지 않음
 *  수정: URL이 바뀐 외부 URL만 */
export const needsImageCopy = (url, originalUrl, isNew) =>
    isNew ? !!url && isValidUrl(url) : shouldMirrorImageUrl(url, originalUrl);

/** Parses fxtwitter API response into partial event form fields. */
export const parseTweetData = (tweet) => {
    const result = parsePostText(tweet.text || "");

    // img_url: photo 우선, 없으면 video thumbnail
    const photo = tweet.media?.photos?.[0];
    const video = tweet.media?.videos?.[0];
    if (photo) {
        const m = photo.url.match(/\/media\/([^.?]+)(?:\.(\w+))?/);
        if (m) result.img_url = `https://pbs.twimg.com/media/${m[1]}?format=${m[2] || "jpg"}&name=large`;
    } else if (video?.thumbnail_url) {
        result.img_url = video.thumbnail_url;
    }
    return result;
};

/** X·인스타 URL → 가져오기 대상. 인스타는 /p/·/reel/(앞에 사용자명 경로가 붙어도 됨), 공유 링크 /share/{id}는 서버에서 해석 */
export const parseSnsPostUrl = (url) => {
    const x = url.match(/(?:twitter\.com|x\.com)\/@?(\w+)\/status\/(\d+)/);
    if (x) return { type: "x", user: x[1], id: x[2], url: `https://x.com/${x[1]}/status/${x[2]}` };
    const ig = url.match(/instagram\.com\/(?:[\w.]+\/)?(p|reels?)\/([A-Za-z0-9_-]{1,24})/);
    if (ig) {
        const kind = ig[1] === "p" ? "p" : "reel";
        return { type: "instagram", id: ig[2], url: `https://www.instagram.com/${kind}/${ig[2]}/` };
    }
    const share = url.match(/instagram\.com\/share\/(?:(?:p|reels?)\/)?([A-Za-z0-9_-]{1,24})/);
    if (share) return { type: "instagram", shareId: share[1] };
    return null;
};

/** 게시물 본문(트윗·인스타 캡션)에서 이벤트명·날짜·시간·장소 추출 */
export const parsePostText = (text) => {
    const result = {};

    // schedule: YYYY.MM.DD / YYYY/MM/DD / YYYY-MM-DD / YYYY년 MM월 DD일
    let m = text.match(/(\d{4})[./-](\d{1,2})[./-](\d{1,2})/)
           || text.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/);
    if (m) result.schedule = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;

    // time_start / time_end: 줄 단위로 스캔, 상단 우선 / 90분 이하 범위는 타임테이블 슬롯으로 건너뜀
    const normalizeTime = t => {
        const [h, min] = t.split(':');
        return `${String(parseInt(h) % 24).padStart(2, '0')}:${min}`;
    };
    const durationMin = (s, e) => {
        const [sh, sm] = s.split(':').map(Number);
        const [eh, em] = e.split(':').map(Number);
        const d = (eh * 60 + em) - (sh * 60 + sm);
        return d < 0 ? d + 1440 : d;
    };
    let firstRange = null;
    for (const tl of text.split('\n').map(l => l.trim()).filter(l => l)) {
        const rangeM = tl.match(/(\d{1,2}:\d{2})\s*[~-]\s*(\d{1,2}:\d{2})/);
        if (rangeM) {
            const s = normalizeTime(rangeM[1].padStart(5, '0'));
            const e = normalizeTime(rangeM[2].padStart(5, '0'));
            if (!firstRange) firstRange = { s, e };
            if (durationMin(s, e) <= 90) continue;
            result.time_start = s;
            result.time_end = e;
            break;
        }
        const timeM = tl.match(/(\d{1,2}:\d{2})/);
        if (timeM) {
            result.time_start = normalizeTime(timeM[1].padStart(5, '0'));
            break;
        }
    }
    if (!result.time_start && firstRange) {
        result.time_start = firstRange.s;
        result.time_end = firstRange.e;
    }

    // strip leading emojis helper
    const stripLeadingEmoji = s => s.replace(/^[\u{1F000}-\u{1FFFF}\u{2600}-\u{27FF}️\s]+/gu, "").trim();

    const looksLikeDate = l =>
        /^\d{4}[./-]\d{1,2}[./-]\d{1,2}/.test(l) || /^\d{4}년\s*\d{1,2}월\s*\d{1,2}일/.test(l);
    const looksLikeTime = l => /^\d{1,2}:\d{2}/.test(l);

    // event_name: after 📝, or first quoted text, or first non-URL non-date line
    m = text.match(/📝\s*(.+)/);
    if (m) {
        result.event_name = m[1].trim();
    } else {
        m = text.match(/[「“””‘’『【](.+?)[」””’』】]/);
        if (m) {
            result.event_name = m[1].trim();
        } else {
            const line = text.split('\n').map(l => l.trim()).find(
                l => l && !/^https?:\/\//.test(l) && !looksLikeDate(l) && !looksLikeTime(l)
            );
            if (line) result.event_name = stripLeadingEmoji(line) || line;
        }
    }

    // location: 1) after 🗺️/📍  2) first non-time non-URL line after the date line
    m = text.match(/(?:🗺️?|📍)\s*(.+)/u);
    if (m) {
        result.location = m[1].trim();
    } else {
        const lines = text.split('\n').map(l => l.trim()).filter(l => l);
        const dateLineIdx = lines.findIndex(l =>
            /\d{4}[./-]\d{1,2}[./-]\d{1,2}/.test(l) || /\d{4}년\s*\d{1,2}월\s*\d{1,2}일/.test(l)
        );
        if (dateLineIdx !== -1) {
            for (let i = dateLineIdx + 1; i < lines.length; i++) {
                const next = lines[i];
                if (looksLikeTime(next)) continue;
                if (/^https?:\/\//.test(next) || /^[#@]/.test(next)) break;
                result.location = stripLeadingEmoji(next) || next;
                break;
            }
        }
    }

    return result;
};

/** Transforms common form fields into Firebase-ready data.
 *  Does NOT handle confirm, img_url, reason — each modal manages those. */
export const buildSubmitData = form => {
    const data = {
        ...form,
        genre: Array.isArray(form.genre) ? form.genre.join(", ") : form.genre || "",
        schedule: new Date(form.schedule).toISOString(),
        time_start: timeToISO(form.time_start, form.schedule),
        time_entrance: timeToISO(form.time_entrance, form.schedule),
        time_end: timeToISO(form.time_end, form.schedule),
    };
    if (!data.time_start) data.time_start = null;
    if (!data.time_entrance) data.time_entrance = null;
    if (!data.time_end) data.time_end = null;
    if (!data.etc) data.etc = null;
    return data;
};

/** 행사명·장소 키워드 매칭 (다녀온 행사 추가, 연말 트리 공용) */
export const matchesKeyword = (event, keyword) => {
    const q = keyword.trim().toLowerCase();
    if (!q) return true;
    return (
        event.event_name?.toLowerCase().includes(q) ||
        event.location?.toLowerCase().includes(q)
    );
};
