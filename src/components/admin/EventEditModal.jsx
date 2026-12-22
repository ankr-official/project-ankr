import { useState, useEffect, useRef } from "react";
import { useEventForm } from "../../hooks/useEventForm";
import { buildSubmitData, inputClass, isValidUrl, parseTweetData, parsePostText, parseSnsPostUrl, needsImageCopy } from "../../utils/eventFormUtils";
import { fetchInstagramPost } from "../../utils/adminApi";
import { ModalShell, ModalCloseButton } from "../form/ModalShell";
import { AutocompleteInput } from "../form/AutocompleteInput";
import { LocationField } from "../form/LocationField";
import { TimeFields } from "../form/TimeFields";
import { GenreSelector } from "../form/GenreSelector";
import { toThumbUrl } from "../../utils/imageUtils";

const UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

const fetchJson = async (url) => {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
};

// X 게시물: fxtwitter 실패 시 vxtwitter(다른 운영자)로 대체 — 한쪽이 중단돼도 가져오기 유지.
// 둘 다 fxtwitter 응답 모양({ text, media: { photos, videos } })으로 맞춰 parseTweetData를 그대로 사용
const X_PROVIDERS = [
    async ({ user, id }) => {
        const data = await fetchJson(`https://api.fxtwitter.com/${user}/status/${id}`);
        if (data.code !== 200 || !data.tweet) throw new Error("tweet not found");
        return data.tweet;
    },
    async ({ user, id }) => {
        const data = await fetchJson(`https://api.vxtwitter.com/${user}/status/${id}`);
        if (typeof data.text !== "string") throw new Error("tweet not found");
        const media = Array.isArray(data.media_extended) ? data.media_extended : [];
        return {
            text: data.text,
            media: {
                photos: media.filter(m => m.type === "image" && m.url).map(m => ({ url: m.url })),
                videos: media.filter(m => m.type !== "image" && m.thumbnail_url).map(m => ({ thumbnail_url: m.thumbnail_url })),
            },
        };
    },
];

async function fetchTweet(target) {
    let lastError;
    for (const provider of X_PROVIDERS) {
        try {
            return await provider(target);
        } catch (e) {
            lastError = e;
        }
    }
    throw lastError;
}

/** X(fxtwitter→vxtwitter) / 인스타(fetchInstagramPost 함수) 게시물 → { text, parsed, url(정규화된 게시물 URL) } */
async function fetchSnsPost(target) {
    if (target.type === "x") {
        const tweet = await fetchTweet(target);
        return { text: tweet.text || "", parsed: parseTweetData(tweet), url: target.url };
    }
    const post = await fetchInstagramPost(target.shareId ? { shareId: target.shareId } : { shortcode: target.id });
    const parsed = parsePostText(post.text || "");
    if (post.imgUrl) parsed.img_url = post.imgUrl;
    return { text: post.text || "", parsed, url: target.url || `https://www.instagram.com/p/${post.shortcode}/` };
}

function FieldError({ message }) {
    if (!message) return null;
    return <p className="text-xs text-left text-red-500 dark:text-red-400 pl-2 mt-1">{message}</p>;
}

export default function EventEditModal({
    event,
    onSave,
    onClose,
    isSaving,
    locationSuggestions = [],
    eventNameSuggestions = [],
    genreSuggestions = [],
}) {
    const isNew = !event?.id;

    const { form, set, toggleGenre, addCustomGenres, removeGenre, locationTbd, handleLocationTbdChange } =
        useEventForm(event, onClose);

    const [imgUrl, setImgUrl] = useState(event?.img_url ?? "");
    const [confirm, setConfirm] = useState(event?.confirm ?? false);
    const [errors, setErrors] = useState({});
    const [submitted, setSubmitted] = useState(false);

    const [tweetUrl, setTweetUrl] = useState("");
    const [isFetching, setIsFetching] = useState(false);
    const [fetchError, setFetchError] = useState("");
    const [fetchNotice, setFetchNotice] = useState("");
    const [imageLinkOnly, setImageLinkOnly] = useState(!isNew);
    const [isAutoFetchingImage, setIsAutoFetchingImage] = useState(false);

    const [imageFile, setImageFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState("");
    const [fileError, setFileError] = useState("");
    const fileInputRef = useRef(null);

    useEffect(() => {
        if (!imageFile) { setPreviewUrl(""); return; }
        const url = URL.createObjectURL(imageFile);
        setPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [imageFile]);

    const handleFileChange = e => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        if (!UPLOAD_TYPES.includes(file.type)) {
            setFileError("JPG, PNG, WEBP, GIF 파일만 업로드할 수 있습니다.");
            return;
        }
        if (file.size > MAX_UPLOAD_BYTES) {
            setFileError("8MB 이하 파일만 업로드할 수 있습니다.");
            return;
        }
        setFileError("");
        setImageFile(file);
        revalidate(form, imgUrl, file);
    };

    const clearImageFile = () => {
        setImageFile(null);
        setFileError("");
        revalidate(form, imgUrl, null);
    };

    // 제보 승인 시: SNS 링크(X·인스타)는 있지만 이미지가 없으면 이미지만 자동 크롤링
    useEffect(() => {
        if (!isNew || !event?.event_url || event?.img_url) return;
        const target = parseSnsPostUrl(event.event_url);
        if (!target) return;
        let cancelled = false;
        setIsAutoFetchingImage(true);
        fetchSnsPost(target)
            .then(({ parsed }) => {
                if (!cancelled && parsed.img_url) setImgUrl(parsed.img_url);
            })
            .catch(() => {})
            .finally(() => { if (!cancelled) setIsAutoFetchingImage(false); });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const matchLocation = (parsed, suggestions) => {
        if (!parsed || !suggestions.length) return parsed || "";
        const norm = s => s.trim().toLowerCase().replace(/\s+/g, " ");
        const np = norm(parsed);
        const exact = suggestions.find(s => norm(s) === np);
        if (exact) return exact;
        const partial = suggestions.find(s => { const ns = norm(s); return ns.includes(np) || np.includes(ns); });
        return partial || parsed;
    };

    const findLocationInText = (text, suggestions) => {
        if (!text || !suggestions.length) return null;
        const norm = s => s.trim().toLowerCase().replace(/\s+/g, " ");
        const nt = norm(text);
        const matches = suggestions.filter(s => s && nt.includes(norm(s)));
        return matches.sort((a, b) => b.length - a.length)[0] || null;
    };

    const handleFetchTweet = async () => {
        setFetchError("");
        setFetchNotice("");
        const target = parseSnsPostUrl(tweetUrl);
        if (!target) { setFetchError("X 또는 인스타그램 게시물 URL을 입력해주세요."); return; }
        setIsFetching(true);
        try {
            const { text: rawText, parsed, url } = await fetchSnsPost(target);
            set("event_url", url);
            // "링크와 이미지만"(기존 이벤트 수정)에서 이미지를 못 찾으면 기존 이미지 유지
            if (parsed.img_url || !imageLinkOnly) setImgUrl(parsed.img_url || "");
            // 나중에 들어온 이미지가 우선: 가져온 이미지가 있으면 선택한 파일 대신 사용
            if (parsed.img_url) setImageFile(null);
            else setFetchNotice("게시물 내용은 가져왔지만 이미지를 찾지 못했습니다. 이미지 파일을 직접 올려주세요.");
            if (!imageLinkOnly) {
                const todayKST = new Date(new Date().getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
                set("event_name", parsed.event_name || "");
                set("schedule", parsed.schedule || todayKST);
                const resolvedLocation = matchLocation(parsed.location, locationSuggestions)
                    || findLocationInText(rawText, locationSuggestions)
                    || parsed.location || "";
                handleLocationTbdChange(false);
                set("location", resolvedLocation);
                set("genre", []);
                set("time_start", parsed.time_start || "");
                set("time_entrance", "");
                set("time_end", parsed.time_end || "");
                set("etc", "");
                setConfirm(false);
            }
            setErrors({});
            setSubmitted(false);
        } catch {
            // 가져오기 서비스(fxtwitter·oginstagram 등)는 외부 비공식 서비스라 중단될 수 있음 → 수동 입력 안내
            setFetchError("게시물을 가져오지 못했습니다. 삭제·비공개 게시물이거나 가져오기 서비스가 일시적으로 막혔을 수 있어요. 이미지 파일을 직접 올리고 내용을 입력해주세요.");
        } finally {
            setIsFetching(false);
        }
    };

    const validate = (f = form, img = imgUrl, file = imageFile) => {
        const errs = {};
        if (!f.event_name.trim()) errs.event_name = "이벤트명을 입력해주세요.";
        if (!f.schedule) errs.schedule = "날짜를 선택해주세요.";
        if (!f.location.trim()) errs.location = "장소를 입력해주세요.";
        if ((f.genre?.length ?? 0) === 0) errs.genre = "장르를 하나 이상 선택해주세요.";
        if (!f.event_url.trim()) {
            errs.event_url = "SNS 링크를 입력해주세요.";
        } else if (!isValidUrl(f.event_url)) {
            errs.event_url = "올바른 URL 형식이 아닙니다. (https://...)";
        }
        if (!file && img && !isValidUrl(img)) errs.img_url = "올바른 URL 형식이 아닙니다. (https://...)";
        return errs;
    };

    const handleSubmit = e => {
        e.preventDefault();
        setSubmitted(true);
        const errs = validate();
        setErrors(errs);
        if (Object.keys(errs).length > 0) return;
        const data = { ...buildSubmitData(form), confirm, img_url: imgUrl };
        if (!data.img_url) data.img_url = null;
        if (event?.id) data.id = event.id;
        onSave(data, imageFile);
    };

    const revalidate = (nextForm = form, nextImg = imgUrl, nextFile = imageFile) => {
        if (submitted) setErrors(validate(nextForm, nextImg, nextFile));
    };

    const handleSet = (field, val) => {
        set(field, val);
        revalidate({ ...form, [field]: val });
    };

    const isDisabled = isSaving;

    return (
        <ModalShell onClose={onClose} maxHeight="calc(100dvh - 5rem)" label="이벤트 편집">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200/70 dark:border-gray-800">
                <h2 className="text-base font-bold text-gray-900 dark:text-white">
                    {event?._duplicate ? "이벤트 복제" : isNew ? "이벤트 추가" : "이벤트 수정"}
                </h2>
                <ModalCloseButton onClick={onClose} />
            </div>

            {/* Form */}
            <form id="event-edit-form" onSubmit={handleSubmit} className="px-6 py-5 space-y-5 overflow-y-auto flex-1">
                {/* SNS(X·인스타) URL로 가져오기 */}
                <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-left pl-2 text-gray-700 dark:text-gray-300">
                        SNS URL로 가져오기
                    </label>
                    <div className="flex gap-2">
                        <input
                            type="text"
                            value={tweetUrl}
                            onChange={e => { setTweetUrl(e.target.value); setFetchError(""); setFetchNotice(""); }}
                            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); handleFetchTweet(); } }}
                            placeholder="X 또는 인스타그램 게시물 URL"
                            className={`${inputClass} flex-1 min-w-0`}
                            disabled={isFetching}
                        />
                        <button
                            type="button"
                            onClick={handleFetchTweet}
                            disabled={isFetching || !tweetUrl.trim()}
                            className="shrink-0 px-3 py-2 rounded-lg text-sm bg-indigo-600 mouse:hover:bg-indigo-700 active:bg-indigo-700 text-white font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
                        >
                            {isFetching
                                ? <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                : <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" /></svg>
                            }
                            가져오기
                        </button>
                    </div>
                    {fetchError && <p className="text-xs text-left text-red-500 dark:text-red-400 pl-2">{fetchError}</p>}
                    {fetchNotice && <p className="text-xs text-left text-amber-600 dark:text-amber-400 pl-2">{fetchNotice}</p>}
                    <label className="flex items-center gap-1.5 pl-2 text-xs text-gray-500 dark:text-gray-400 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={imageLinkOnly}
                            onChange={e => setImageLinkOnly(e.target.checked)}
                            className="w-3.5 h-3.5 rounded-sm accent-indigo-600"
                        />
                        링크와 이미지만
                    </label>
                    {!isNew && !imageLinkOnly && (
                        <p className="text-xs text-amber-600 dark:text-amber-400 pl-2">
                            체크 해제 시 이벤트명·날짜·장소·장르·시간·기타 정보가 게시물 내용으로 덮어써집니다.
                        </p>
                    )}
                </div>

                {/* 이벤트명 */}
                <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-left pl-2 text-gray-700 dark:text-gray-300">
                        이벤트명 <span className="text-red-500">*</span>
                    </label>
                    <AutocompleteInput
                        value={form.event_name}
                        onChange={v => handleSet("event_name", v)}
                        suggestions={eventNameSuggestions}
                        placeholder="이벤트 이름을 입력하세요"
                        className={`${inputClass}${errors.event_name ? " border-red-400 dark:border-red-500" : ""}`}
                        required
                    />
                    <FieldError message={errors.event_name} />
                </div>

                {/* 날짜 + 장소 */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <label className="block text-sm font-medium text-left pl-2 text-gray-700 dark:text-gray-300">
                            날짜 <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="date"
                            required
                            value={form.schedule}
                            onChange={e => handleSet("schedule", e.target.value)}
                            className={`${inputClass}${errors.schedule ? " border-red-400 dark:border-red-500" : ""}`}
                        />
                        <FieldError message={errors.schedule} />
                    </div>
                    <div>
                        <LocationField
                            value={form.location}
                            onChange={v => handleSet("location", v)}
                            suggestions={locationSuggestions}
                            locationTbd={locationTbd}
                            onTbdChange={handleLocationTbdChange}
                        />
                        <FieldError message={errors.location} />
                    </div>
                </div>

                {/* 시간 */}
                <div className="space-y-1">
                    <TimeFields value={form} onChange={(field, val) => {
                        set(field, val);
                        revalidate({ ...form, [field]: val });
                    }} />
                    <FieldError message={errors.time} />
                </div>

                {/* 장르 */}
                <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-left pl-2 text-gray-700 dark:text-gray-300">
                        장르 <span className="text-red-500">*</span>
                    </label>
                    <GenreSelector
                        genres={form.genre}
                        onToggle={g => { toggleGenre(g); if (submitted) setErrors(validate()); }}
                        onAdd={g => { addCustomGenres(g); if (submitted) setErrors(validate()); }}
                        onRemove={g => { removeGenre(g); if (submitted) setErrors(validate()); }}
                        suggestions={genreSuggestions}
                    />
                    <FieldError message={errors.genre} />
                </div>

                {/* URL 정보 */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <label className="block text-sm font-medium text-left pl-2 text-gray-700 dark:text-gray-300">
                            이벤트 SNS 링크 <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                            <input
                                type="text"
                                value={form.event_url}
                                onChange={e => handleSet("event_url", e.target.value)}
                                placeholder="https://..."
                                className={`${inputClass} pr-9${errors.event_url ? " border-red-400 dark:border-red-500" : ""}`}
                            />
                            {isValidUrl(form.event_url) && (
                                <a
                                    href={form.event_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    tabIndex={-1}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 active:text-indigo-500 mouse:hover:text-indigo-500 dark:active:text-indigo-400 dark:mouse:hover:text-indigo-400 transition-colors"
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                    </svg>
                                </a>
                            )}
                        </div>
                        <FieldError message={errors.event_url} />
                    </div>
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                            <label className="flex items-center gap-1.5 text-sm font-medium text-left pl-2 text-gray-700 dark:text-gray-300">
                                이미지
                                {isAutoFetchingImage && (
                                    <span className="flex items-center gap-1 text-xs font-normal text-gray-400 dark:text-gray-500">
                                        <div className="w-3 h-3 border-2 border-gray-300 dark:border-gray-600 border-t-indigo-500 rounded-full animate-spin" />
                                        자동 가져오는 중...
                                    </span>
                                )}
                            </label>
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={isSaving || isAutoFetchingImage}
                                className="shrink-0 inline-flex items-center gap-1 px-2 py-1 -my-1 rounded-md text-xs font-medium text-indigo-600 dark:text-indigo-400 active:bg-indigo-50 mouse:hover:bg-indigo-50 dark:active:bg-indigo-500/10 dark:mouse:hover:bg-indigo-500/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                                </svg>
                                {imageFile ? "다른 파일 선택" : "파일 업로드"}
                            </button>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept={UPLOAD_TYPES.join(",")}
                                onChange={handleFileChange}
                                className="hidden"
                            />
                        </div>
                        {imageFile && (
                            <div className="flex items-center gap-3 p-2 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-200/70 dark:border-gray-700/70">
                                {previewUrl && (
                                    <img src={previewUrl} alt="" className="w-12 h-12 rounded-md object-cover shrink-0 bg-gray-200 dark:bg-gray-700" />
                                )}
                                <div className="flex-1 min-w-0 text-left">
                                    <p className="text-sm text-gray-900 dark:text-white truncate">{imageFile.name}</p>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        {(imageFile.size / 1024 / 1024).toFixed(1)}MB · 저장 시 업로드됩니다
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={clearImageFile}
                                    disabled={isSaving}
                                    aria-label="선택한 파일 제거"
                                    className="shrink-0 p-1.5 rounded-md text-gray-400 active:text-red-500 mouse:hover:text-red-500 dark:active:text-red-400 dark:mouse:hover:text-red-400 active:bg-gray-200 mouse:hover:bg-gray-200 dark:active:bg-gray-700 dark:mouse:hover:bg-gray-700 transition-colors disabled:opacity-40"
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                </button>
                            </div>
                        )}
                        {/* 파일을 고른 뒤에도 URL 입력 가능 — 입력하면 파일 대신 URL 사용 (나중에 넣은 쪽 우선) */}
                        <div className="flex items-center gap-2">
                                {!imageFile && isValidUrl(imgUrl) && (
                                    <img
                                        src={toThumbUrl(imgUrl)}
                                        onError={e => { if (e.currentTarget.src !== imgUrl) e.currentTarget.src = imgUrl; }}
                                        alt=""
                                        referrerPolicy={imgUrl.includes("pbs.twimg.com") ? "no-referrer" : undefined}
                                        className="w-9 h-9 rounded-md object-cover shrink-0 bg-gray-200 dark:bg-gray-700"
                                    />
                                )}
                                <div className="flex-1 min-w-0">
                                <div className="relative">
                                    <input
                                        type="text"
                                        value={imageFile ? "" : imgUrl}
                                        onChange={e => { setImageFile(null); setImgUrl(e.target.value); revalidate(form, e.target.value, null); }}
                                        placeholder={imageFile ? "URL을 입력하면 파일 대신 사용됩니다" : "https://..."}
                                        disabled={isAutoFetchingImage}
                                        className={`${inputClass} pr-9${errors.img_url ? " border-red-400 dark:border-red-500" : ""}`}
                                    />
                                    {!imageFile && isValidUrl(imgUrl) && (
                                        <a
                                            href={imgUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            tabIndex={-1}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 active:text-indigo-500 mouse:hover:text-indigo-500 dark:active:text-indigo-400 dark:mouse:hover:text-indigo-400 transition-colors"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                            </svg>
                                        </a>
                                    )}
                                </div>
                                </div>
                            </div>
                        {!imageFile && needsImageCopy(imgUrl, event?.img_url, isNew) && (
                            <p className="text-xs text-left text-gray-500 dark:text-gray-400 pl-2">
                                저장 시 R2에 자동 저장됩니다
                            </p>
                        )}
                        <FieldError message={fileError || errors.img_url} />
                    </div>
                </div>

                {/* 기타 정보 */}
                <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-left pl-2 text-gray-700 dark:text-gray-300">
                        기타 정보
                    </label>
                    <textarea
                        value={form.etc}
                        onChange={e => set("etc", e.target.value)}
                        placeholder="추가 정보를 입력하세요"
                        rows={3}
                        className={`${inputClass} resize-none`}
                    />
                </div>

                {/* 표출 여부 토글 */}
                <div
                    className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-200/70 dark:border-gray-700/70 cursor-pointer select-none"
                    onClick={() => setConfirm(v => !v)}
                >
                    <p className="text-sm font-medium text-gray-700 dark:text-gray-300">표출 여부</p>
                    <div
                        role="switch"
                        aria-checked={confirm}
                        className={`relative w-11 h-6 rounded-full transition-colors duration-200 ${
                            confirm ? "bg-indigo-600" : "bg-gray-300 dark:bg-gray-600"
                        }`}
                    >
                        <span
                            className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white shadow-md transition-transform duration-200 ${
                                confirm ? "translate-x-5" : "translate-x-0"
                            }`}
                        />
                    </div>
                </div>
            </form>

            {/* Footer */}
            <div className="flex gap-2 px-6 py-4 border-t border-gray-200/70 dark:border-gray-800">
                <button
                    type="button"
                    onClick={onClose}
                    disabled={isSaving}
                    className="flex-1 px-4 py-2.5 rounded-lg text-sm bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 active:bg-gray-200 mouse:hover:bg-gray-200 dark:active:bg-gray-700 dark:mouse:hover:bg-gray-700 transition-colors disabled:opacity-50"
                >
                    취소
                </button>
                <button
                    type="submit"
                    form="event-edit-form"
                    disabled={isDisabled}
                    className="flex-1 px-4 py-2.5 rounded-lg text-sm bg-indigo-600 active:bg-indigo-700 mouse:hover:bg-indigo-700 text-white font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                    {isSaving && (
                        <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    )}
                    {isNew ? "추가하기" : "저장하기"}
                </button>
            </div>
        </ModalShell>
    );
}
