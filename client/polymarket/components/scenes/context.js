export const SCENE_IDS = ["independent", "ranked", "deadline", "threshold", "ordered", "sports", "combo", "orders", "positions"];
export function sideLabel(t, side) {
    return side === "YES" ? t.yes : t.no;
}
