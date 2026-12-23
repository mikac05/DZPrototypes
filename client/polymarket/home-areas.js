// Site home sections (Prototype-only): 遊戲管理 → 所有遊戲 → 主頁遊戲區管理.
// This page already exists in production and stays as it is: Prediction Market is not a game area.
// Its entry is in the member side menu, switched by state.ops.entryOn (營運與風控設定).
// The back office writes state.ops.homeAreas and the member home reads it for order and visibility.

// Options in the live dropdown order. Keys match the member home.
export const AREAS = {
  hot: "熱門", featured: "精選", rec: "推薦", bonus: "彩金", own: "自研", fresh: "新遊", live: "真人",
  slots: "電子", fishing: "捕魚", sports: "體育", cards: "棋牌", esports: "電競", lottery: "彩票",
};
const TABS = { platform: "平台管理", games: "子遊戲管理", areas: "主頁遊戲區管理", areaGames: "遊戲區遊戲管理" };

const CREATED = Date.UTC(2026, 11, 1, 2);
export const defaultAreas = () =>
  [["hot", 1], ["featured", 2], ["rec", 3], ["slots", 10], ["lottery", 11], ["fishing", 12],
    ["live", 13], ["sports", 14], ["esports", 15], ["cards", 16]]
    .map(([key, sort]) => ({ key, sort, on: true, note: "", created: CREATED }));

const bySort = (a, b) => a.sort - b.sort || a.created - b.created;
export const areaList = (state) =>
  (Array.isArray(state?.ops?.homeAreas) ? state.ops.homeAreas : defaultAreas())
    .filter((a) => AREAS[a.key]) // states saved while 預測市場 was a home section
    .sort(bySort);
export const entryOn = (state) => state?.ops?.entryOn !== false;
export const visibleAreas = (state) => areaList(state).filter((a) => a.on).map((a) => a.key);

let tab = "areas", from = "", to = "", status = "";
export function areaFilter(form) {
  const v = form ? Object.fromEntries(new FormData(form)) : {};
  from = v.from || "";
  to = v.to || "";
  status = v.status || "";
}
export const areaTab = (k) => { if (TABS[k]) tab = k; };

export function areasPage(state, fmt, esc) {
  const tabs = `<div class="tabs">${Object.entries(TABS)
    .map(([k, l]) => `<button class="tab-btn ${k === tab ? "active" : ""}" data-a="area-tab:${k}">${l}</button>`).join("")}</div>`;
  const wrap = (body) => `<section class="native areas"><div class="page-head"><h1>所有遊戲</h1></div><div class="panel">${tabs}${body}</div></section>`;
  if (tab === "areaGames")
    return wrap(`<div class="empty-box">此演示未接入遊戲區的遊戲資料。</div>`);
  if (tab !== "areas") return wrap(`<div class="empty-box">此演示未接入遊戲資料。</div>`);
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone: state.zone });
  const rows = areaList(state).filter((a) => {
    const d = day.format(a.created);
    return (!from || d >= from) && (!to || d <= to) && (!status || a.on === (status === "on"));
  });
  const opt = (v, l) => `<option value="${v}" ${status === v ? "selected" : ""}>${l}</option>`;
  return wrap(`<form id="area-filter">
      <label>創建時間 <input name="from" type="date" value="${esc(from)}" aria-label="創建時間（起）"></label>
      <label>至 <input name="to" type="date" value="${esc(to)}" aria-label="創建時間（止）"></label>
      <label>狀態 <select name="status">${opt("", "請選擇狀態")}${opt("on", "開啟")}${opt("off", "關閉")}</select></label>
      <button class="btn primary">搜尋</button><button class="btn" type="reset">重置</button></form>
    <div class="report-card"><div class="area-bar"><button class="btn primary" data-a="area-form">＋ 新增</button>
      <span class="text-muted">會員首頁依排序號由小到大顯示。沒有內容的遊戲區不會出現。</span></div>
    <div class="table-wrap"><table><thead><tr><th>遊戲區</th><th>排序號</th><th>創建時間</th><th>狀態</th><th>操作</th></tr></thead><tbody>
    ${rows.map((a) => `<tr data-area="${a.key}"><td><span class="tag blue">${AREAS[a.key]}</span></td><td>${a.sort}</td><td>${fmt(a.created)}</td>
      <td><button role="switch" aria-checked="${a.on}" class="display-control" aria-label="${AREAS[a.key]} 首頁顯示" data-a="area-switch:${a.key}"><i></i>${a.on ? "開啟" : "關閉"}</button></td>
      <td><button class="btn sm ghost" data-a="area-form:${a.key}">修改</button> <button class="btn sm danger" data-a="area-del:${a.key}">刪除</button></td></tr>`).join("") ||
      `<tr><td colspan="5">查無資料</td></tr>`}</tbody></table></div><p>共 ${rows.length} 筆</p></div>`);
}

export function areaForm(state, key, esc) {
  const list = areaList(state), a = list.find((x) => x.key === key);
  const used = new Set(list.map((x) => x.key));
  const icon = `<div class="area-icon"><span aria-hidden="true">＋</span><small>推薦尺寸：208 x 286，支援 JPG/PNG/GIF 格式，大小不超過 5MB</small></div>`;
  return `<div class="area-form">
    <div class="field"><label for="areaKey">遊戲區 *</label><select id="areaKey" ${a ? "disabled" : ""}>
      ${a ? "" : `<option value="">請選擇遊戲區</option>`}${Object.entries(AREAS).filter(([k]) => (a ? k === key : !used.has(k)))
        .map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></div>
    <div class="field"><label for="areaSort">排序號 *</label><input id="areaSort" type="number" min="1" step="1" placeholder="請輸入排序號" value="${a?.sort ?? ""}"></div>
    <div class="field"><label>圖標</label><div class="area-icons">${icon}${icon}</div><span class="field-hint">此演示不上傳圖片</span></div>
    <div class="field"><label for="areaNote">備註</label><textarea id="areaNote" rows="3" placeholder="請輸入內容">${esc(a?.note ?? "")}</textarea></div>
    <span class="field-error" id="areaError" role="alert"></span></div>`;
}

// Returns an error message, or null when the form can be saved.
export function areaError(state, key, sort, isNew) {
  if (!AREAS[key]) return "請選擇遊戲區";
  if (!Number.isSafeInteger(sort) || sort < 1) return "排序號須為大於 0 的整數";
  if (isNew && areaList(state).some((a) => a.key === key)) return "這個遊戲區已經新增過";
  return null;
}
