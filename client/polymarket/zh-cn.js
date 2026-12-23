// Shared Traditional -> Simplified Chinese converter for PM-V5 pages (Prototype-only).
// Phrase overrides run before character mapping to keep ambiguous terms accurate (e.g. 覆核/复核 vs 覆蓋/覆盖).
export const ZH_PHRASES = [
  ["覆核", "复核"],
  ["反覆", "反复"],
  ["覆蓋", "覆盖"],
];

export const ZH_PAIRS =
  "並并 競竞 魚鱼 絡络 廳厅 佇伫 併并 來来 係系 倉仓 個个 們们 倫伦 側侧 偵侦 偽伪 備备 傳传 傷伤 僅仅 價价 億亿 儘尽 優优 儲储 兌兑 內内 兩两 冊册 冪幂 凍冻 別别 刪删 則则 剛刚 創创 劃划 動动 務务 勝胜 勢势 勵励 匯汇 區区 協协 參参 員员 問问 啞哑 啟启 單单 嗎吗 嘗尝 嚴严 囉啰 圍围 圓圆 圖图 團团 執执 報报 場场 塊块 墊垫 壓压 壞坏 夠够 娛娱 學学 實实 寧宁 審审 寫写 寬宽 寶宝 將将 專专 尋寻 對对 導导 層层 屬属 師师 帳账 帶带 幣币 幫帮 幾几 庫库 廢废 廣广 張张 強强 彈弹 彙汇 後后 徑径 從从 復复 恆恒 態态 憑凭 應应 戀恋 戰战 戲戏 戶户 捨舍 掃扫 掛挂 採采 換换 損损 搖摇 摺折 擁拥 擇择 擊击 擋挡 擔担 據据 擬拟 擴扩 擾扰 攔拦 敗败 數数 斷断 於于 時时 晉晋 晝昼 暫暂 書书 會会 東东 條条 業业 極极 構构 樂乐 標标 樣样 樹树 機机 橫横 檔档 檢检 檻槛 欄栏 權权 歡欢 歲岁 歷历 歸归 殺杀 決决 沒没 沖冲 況况 洩泄 淨净 淺浅 減减 測测 準准 滾滚 滿满 漲涨 潔洁 潤润 濟济 濾滤 瀏浏 灣湾 為为 無无 熱热 營营 爭争 狀状 狹狭 獎奖 獨独 獲获 現现 環环 產产 畫画 異异 當当 發发 盃杯 盞盏 盡尽 監监 盤盘 盪荡 確确 碼码 礎础 礙碍 稅税 種种 稱称 竊窃 筆笔 節节 範范 篩筛 簡简 籤签 紀纪 約约 紅红 納纳 紐纽 純纯 紙纸 級级 細细 終终 組组 結结 絕绝 給给 統统 綁绑 經经 綠绿 維维 網网 線线 編编 練练 縣县 縮缩 縱纵 總总 繪绘 繼继 續续 罰罚 義义 習习 聯联 聲声 聽听 腦脑 臉脸 臨临 臺台 與与 舉举 舊旧 莊庄 萬万 著着 蓋盖 薦荐 藍蓝 蘋苹 處处 號号 虧亏 蝕蚀 術术 衝冲 裏里 補补 裝装 裡里 製制 複复 見见 規规 視视 覽览 觀观 觸触 訂订 計计 訊讯 訖讫 託托 記记 訪访 設设 許许 訴诉 註注 評评 詢询 試试 話话 該该 詳详 誌志 認认 誘诱 語语 誠诚 誤误 說说 誰谁 調调 請请 論论 諾诺 謂谓 謝谢 證证 識识 譯译 議议 護护 讀读 變变 讓让 負负 財财 貨货 責责 買买 貸贷 費费 資资 賠赔 賣卖 賴赖 賺赚 賽赛 贏赢 跡迹 軍军 軟软 軸轴 較较 載载 輕轻 輪轮 輯辑 輸输 轉转 辦办 這这 連连 週周 進进 遊游 運运 過过 達达 遞递 適适 遲迟 選选 還还 邊边 鄉乡 釋释 釐厘 鈕钮 鈴铃 銀银 銷销 鋪铺 鋼钢 錄录 錢钱 錨锚 錯错 錶表 鍵键 鍾钟 鎖锁 鏈链 鐘钟 鑄铸 長长 門门 閉闭 開开 間间 閱阅 關关 陣阵 陳陈 隊队 階阶 際际 隨随 險险 隱隐 隻只 雙双 雜杂 離离 電电 靈灵 靜静 響响 頁页 頂顶 項项 順顺 須须 預预 頓顿 領领 頭头 頸颈 頻频 題题 額额 顏颜 願愿 類类 顯显 風风 餅饼 餘余 駁驳 驗验 驟骤 體体 鬆松 鬥斗 麼么 黃黄 點点 齊齐";

export const ZH_MAP = Object.fromEntries(
  ZH_PAIRS.split(" ")
    .filter((p) => p.length === 2)
    .map((p) => [p[0], p[1]]),
);

export function toZhCN(input) {
  let out = String(input ?? "");
  for (const [tw, cn] of ZH_PHRASES) {
    if (out.includes(tw)) out = out.replaceAll(tw, cn);
  }
  return out.replace(/./gu, (c) => ZH_MAP[c] || c);
}

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "INPUT", "TEXTAREA"]);
const TRANS_ATTRS = ["aria-label", "title", "placeholder"];

export function applyZhCN(root, skipSelector = "#ops-lang, #lang, #top-lang, [data-no-i18n]") {
  if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const p = node.parentElement;
    if (!p || SKIP_TAGS.has(p.tagName) || (skipSelector && p.closest(skipSelector))) continue;
    const next = toZhCN(node.nodeValue);
    if (next !== node.nodeValue) node.nodeValue = next;
  }
  for (const el of root.querySelectorAll("[aria-label],[title],[placeholder]")) {
    if (skipSelector && el.closest(skipSelector)) continue;
    for (const attr of TRANS_ATTRS) {
      const v = el.getAttribute(attr);
      if (!v) continue;
      const next = toZhCN(v);
      if (next !== v) el.setAttribute(attr, next);
    }
  }
}
