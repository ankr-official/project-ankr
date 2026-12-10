import * as htmlToImage from "html-to-image";

// 외부 이미지 로드 실패(CORS 등) 시 저장 전체가 실패하지 않도록 쓰는 1x1 투명 GIF
const TRANSPARENT_PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/**
 * DOM → PNG dataURL (영수증·연말 트리 공용).
 * 화면용 축소(scale)는 html-to-image가 만드는 복제본에만 풀어서 렌더링 — 원본 DOM을 건드리지 않아 화면이 깜빡이지 않음
 * (이미지 크기는 레이아웃 크기 기준이라 transform 영향 없음)
 */
export const exportNodeToPng = (node, { width = 600, pixelRatio = 2 } = {}) =>
  htmlToImage.toPng(node, {
    cacheBust: true,
    quality: 1,
    pixelRatio,
    width,
    imagePlaceholder: TRANSPARENT_PIXEL,
    style: { transform: "scale(1)", transformOrigin: "top left" },
  });

export const downloadDataUrl = (dataUrl, fileName) => {
  const link = document.createElement("a");
  link.download = fileName;
  link.href = dataUrl;
  link.click();
};
