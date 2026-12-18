// Existing tenant tables. Only synthetic prediction-market rows are included.
const labels = {
  betsSite: "投注記錄", ledgerSite: "帳變記錄", gamesSite: "遊戲統計", dailySite: "營運統計"
};
const heads = {
  betsSite:"投注單號 遊戲類型 遊戲平台 會員帳號 遊戲名稱 投注金額 有效打碼量 派獎金額 輸贏金額 手續費 投注時間 採集時間",
  ledgerSite:"會員帳號 會員UID 錢包類型 帳變類型 變動前金額 變動後金額 變動金額 操作員 備註 變動時間",
  gamesSite:"平台名稱 投注人數 注單數 有效投注 損益 殺率 派獎金額",
  dailySite:"統計日期 有效投注 總盈虧 投注人數"
};
let filters={},offset=0;
export function clearReport(){filters={};offset=0}
export function report(name,s,fills,users,fmt,esc){
  const money=x=>String(x/1e6);
  const day=ts=>new Intl.DateTimeFormat("sv-SE",{timeZone:s.zone}).format(ts);
  const inRange=ts=>(!filters.start||day(ts)>=filters.start)&&(!filters.end||day(ts)<=filters.end);
  const member=u=>!filters.user||[users[u].name,users[u].code].join(" ").includes(filters.user);
  const amount=x=>(!filters.min||+money(x)>=+filters.min)&&(!filters.max||+money(x)<=+filters.max);
  const items=fills.filter(f=>inRange(f.time)&&member(f.u)&&amount(f.principal)&&(!filters.q||f.marketTitle.includes(filters.q)));
  const ledger=s.ledger.filter(e=>inRange(e.time)&&member(e.u)&&amount(e.delta)&&(!filters.type||e.type===filters.type));
  const people=rows=>new Set(rows.map(f=>f.u)).size;
  const dates=[...new Set([...items,...ledger].map(x=>day(x.time)))].sort().reverse();
  const rows={
    betsSite:items.map(f=>[f.fillId+"-"+f.u,"預測市場","本站",users[f.u].name,f.marketTitle+" "+(f.sell?"賣":"買")+(f.side?"NO":"YES"),money(f.principal),0,"—","—",money(f.fee),fmt(f.time),fmt(f.time)]),
    ledgerSite:ledger.map(e=>[users[e.u].name,users[e.u].code,"主錢包",e.type,money(e.before),money(e.after),money(e.delta),"系統",e.ref,fmt(e.time)]),
    gamesSite:[["本站 · 預測市場",people(items),items.length,0,"—","—",money(ledger.filter(e=>e.type==="結算").reduce((v,e)=>v+e.delta,0))]],
    dailySite:dates.map(d=>[d,0,"—",people(items.filter(f=>day(f.time)===d))])
  }[name];
  if(offset>=rows.length)offset=0;
  const input=(id,label,type="text")=>'<label>'+label+' <input name="'+id+'" type="'+type+'" '+(type==="number"?'step="any"':'')+' value="'+esc(filters[id]||"")+'"></label>';
  const stat=name==="gamesSite"||name==="dailySite";
  return `<section class="native"><form id="site-filter">
    ${input("start","開始日期","date")}${input("end","結束日期","date")}
    ${stat?"":input("user","會員帳號")+input("min","最小金額","number")+input("max","最大金額","number")}
    ${name==="betsSite"?input("q","子遊戲名稱"):""}
    ${name==="ledgerSite"?'<label>帳變類型 <select name="type"><option value="">全部</option>'+[...new Set(s.ledger.map(x=>x.type))].map(t=>'<option '+(filters.type===t?'selected':'')+'>'+esc(t)+'</option>').join("")+'</select></label>':''}
    <button class="btn primary">搜尋</button><button class="btn" type="reset">重置</button></form>
    <div class="report-card"><h3>${labels[name]}</h3>
    <p>僅列本站預測市場的合成資料 · ${esc(s.zone)} · U　${name==="ledgerSite"?"只列實收支，保留及解鎖未重複列入。":"逐筆會員成交計注單。派付按持倉計，未核定的輸贏與比率顯示 —。有效投注採預設關閉。"}</p>
    <div style="overflow:auto"><table><thead><tr>${heads[name].split(" ").map(h=>"<th>"+h+"</th>").join("")}</tr></thead><tbody>
    ${rows.slice(offset,offset+20).map(r=>"<tr>"+r.map(v=>"<td>"+esc(String(v))+"</td>").join("")+"</tr>").join("")||'<tr><td colspan="12">查無資料。請先至客戶端完成交易，或重置篩選。</td></tr>'}</tbody></table></div>
    <p>共 ${rows.length} 筆　每頁 20 筆　<button class="btn" id="prev20" ${offset?"":"disabled"}>上一頁</button>　${1+offset/20}　<button class="btn" id="next20" ${offset+20<rows.length?"":"disabled"}>下一頁</button></p></div></section>`;
}
export function bindReport(render){
 const form=document.querySelector("#site-filter");
 if(!form)return;
 form.onsubmit=e=>{e.preventDefault();filters=Object.fromEntries(new FormData(form));offset=0;render()};
 form.onreset=e=>{e.preventDefault();clearReport();render()};
 document.querySelector("#prev20").onclick=()=>{offset-=20;render()};
 document.querySelector("#next20").onclick=()=>{offset+=20;render()};
}
