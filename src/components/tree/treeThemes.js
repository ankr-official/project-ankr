// 연말 트리 색 테마. light/dark = 층을 번갈아 칠하는 두 색, lights = 전구 가랜드, paleStar = 흰 장식 별 대체색,
// button/buttonText = 색 선택 버튼의 배경·글자색 (글자가 잘 읽히는 쪽 색으로)
export const TREE_THEMES = {
  green: { label: "그린", light: "#257860", dark: "#134E3D", lights: "#FFFFFF", paleStar: "#F2F2F2", button: "#257860", buttonText: "#FFFFFF" },
  pink: { label: "핑크", light: "#F29AB8", dark: "#D9668F", lights: "#FFFFFF", paleStar: "#FFF1F5", button: "#D9668F", buttonText: "#FFFFFF" },
  // 흰 트리에서는 흰 전구·흰 별이 안 보이므로 금색 전구, 회색 별
  white: { label: "화이트", light: "#F1F5F9", dark: "#CBD5E1", lights: "#F8AC30", paleStar: "#94A3B8", button: "#F1F5F9", buttonText: "#334155" },
};

export const DEFAULT_TREE_THEME = "green";
