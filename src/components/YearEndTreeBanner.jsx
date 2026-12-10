import { Link } from "react-router";
import { kstDateStr } from "../utils/dateUtils";
import { TREE_YEAR } from "../constants";

// KST 기준 노출 기간 (12/1 ~ 다음 해 1/15)
const SHOW_FROM = `${TREE_YEAR}-12-01`;
const SHOW_UNTIL = `${TREE_YEAR + 1}-01-15`;

const isTreeBannerPeriod = () => {
    const today = kstDateStr(new Date());
    return today >= SHOW_FROM && today <= SHOW_UNTIL;
};

/** 노출 기간에만 렌더링 */
export function YearEndTreeBanner() {
    if (!isTreeBannerPeriod()) return null;
    return (
        <Link
            to="/tree2026"
            className="block mb-8 w-full overflow-hidden rounded-lg border border-amber-400/70 bg-linear-to-r from-emerald-950 via-green-900 to-red-950 shadow-[0_0_40px_rgba(248,250,252,0.08)] ring-1 ring-amber-500/20 transition-all active:-translate-y-0.5 mouse:hover:-translate-y-0.5 active:border-amber-300 mouse:hover:border-amber-300 active:shadow-[0_0_55px_rgba(250,250,250,0.18)] mouse:hover:shadow-[0_0_55px_rgba(250,250,250,0.18)]"
        >
            <div className="flex relative flex-col px-4 py-3 lg:px-6 lg:py-4">
                <div className="absolute inset-0 opacity-40 mix-blend-screen pointer-events-none">
                    <div className="h-full w-full bg-[radial-gradient(circle_at_10%_0%,rgba(250,250,250,0.18),transparent_55%),radial-gradient(circle_at_90%_100%,rgba(251,191,36,0.28),transparent_55%)]" />
                </div>
                <span className="text-[0.65rem] font-mono tracking-[0.4em] text-amber-200/80 uppercase lg:text-xs">
                    Year-End Special
                </span>
                <span className="mt-0.5 text-sm font-semibold text-amber-50 lg:text-base">
                    🎄 {TREE_YEAR}년을 보내며, 나만의 트리를 꾸며보세요
                </span>
            </div>
        </Link>
    );
}
