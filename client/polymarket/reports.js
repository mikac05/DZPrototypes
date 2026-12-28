import { WHY, currencyOf, symbolOf } from "./pm5-book.js";
// Host navigation stays intact. This local preview only has a prediction-market data source.
const labels={betsSite:"投注紀錄",ledgerSite:"帳變紀錄",gamesSite:"遊戲統計",dailySite:"營運統計"};
const heads={
  betsSite:["成交時間","成交單號","原委託","會員","題目與選項","交易","份數 × 價格","成交本金","手續費","淨收支"],
  ledgerSite:["變動時間","會員","會員 UID","錢包","帳變類型","說明","變動前","變動後","變動金額","關聯單號"],
  gamesSite:["分類","交易人數","會員側筆數","撮合次數","成交份數","手續費淨額","派付","補派","追回"],
  dailySite:["統計日期","撮合次數","成交份數","派付","補派","追回","手續費淨額","交易人數"]
};
// A return also names the payouts it came from.
export const refText=e=>e.ref+(e.origin?.length?"（原單 "+e.origin.join("、")+"）":"");
let filters={},offset=0,product="pm";
export function clearReport(){filters={};offset=0;product="pm"}
export function report(name,s,fills,users,fmt,esc){
  const money=x=>String(x/1e6);
  // Tables always show 2 to 4 decimals, so amounts line up.
  const cash=x=>(x/1e6).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:4});
  const dateFmt=new Intl.DateTimeFormat("sv-SE",{timeZone:s.zone});
  const day=ts=>dateFmt.format(ts);
  const inRange=ts=>(!filters.start||day(ts)>=filters.start)&&(!filters.end||day(ts)<=filters.end);
  const matches=(key,...values)=>!filters[key]||values.join(" ").toLowerCase().includes(filters[key].trim().toLowerCase());
  const member=u=>matches("user",users[u].name,users[u].code,users[u].masked);
  // Size only: a minimum of 1 must not hide every debit.
  const amount=x=>(!filters.min||+money(Math.abs(x))>=+filters.min)&&(!filters.max||+money(Math.abs(x))<=+filters.max);
  const items=fills.filter(f=>inRange(f.time)&&member(f.u)&&amount(f.principal)&&
    matches("q",f.marketTitle,f.event,f.fillId,f.tradeId,f.orderId));
  const ledger=s.ledger.filter(e=>inRange(e.time)&&member(e.u)&&amount(e.delta)&&
    (!filters.type||e.type===filters.type)&&matches("ref",refText(e)));
  const stats=(sides,entries)=>{
    const trades=new Map(sides.map(r=>[r.tradeId,r.q]));
    const sum=test=>entries.reduce((v,e)=>v+(test(e)?e.delta:0),0), of=type=>cash(sum(e=>e.type===type));
    return {people:new Set(sides.map(r=>r.u)).size,trades:trades.size,
      shares:[...trades.values()].reduce((v,q)=>v+q,0),
      // Fees come from the fills. A fee returned on a void lowers the day it is paid back.
      fees:cash(sides.reduce((v,r)=>v+r.fee,0)-sum(e=>e.type==="退款"&&e.why==="fee")),
      paid:of("派付"),extra:of("補派"),back:cash(-sum(e=>e.type==="追回")||0)};
  };
  const all=stats(items,ledger);
  const dates=[...new Set([...items,...ledger].map(x=>day(x.time)))].sort().reverse();
  const rows={
    betsSite:items.map(r=>[fmt(r.time),r.fillId,r.orderId,users[r.u].name+" · "+users[r.u].masked,
      r.marketTitle+" "+(r.side?"NO":"YES"),r.type,r.q+" × "+r.p+"%",
      cash(r.principal),cash(r.fee),cash(r.netCash)]),
    ledgerSite:ledger.map(e=>[fmt(e.time),users[e.u].name,users[e.u].masked,"主錢包",e.type,WHY[e.why]?.[0]||"—",
      cash(e.before),cash(e.after),cash(e.delta),refText(e)]),
    gamesSite:dates.length?[["預測市場",all.people,items.length,all.trades,all.shares,all.fees,all.paid,all.extra,all.back]]:[],
    dailySite:dates.map(d=>{
      const r=stats(items.filter(f=>day(f.time)===d),ledger.filter(e=>day(e.time)===d));
      return [d,r.trades,r.shares,r.paid,r.extra,r.back,r.fees,r.people];
    })
  }[name];
  if(offset>=rows.length)offset=0;
  const input=(id,label,type="text")=>'<label>'+label+' <input name="'+id+'" type="'+type+'" '+(type==="number"?'step="any"':'')+' value="'+esc(filters[id]||"")+'"></label>';
  const stat=name==="gamesSite"||name==="dailySite";
  const tabs=name==="ledgerSite"?"":`<div class="tabs">
    <button class="tab-btn ${product==="game"?"active":""}" data-report="game">遊戲</button>
    <button class="tab-btn ${product==="pm"?"active":""}" data-report="pm">預測市場</button></div>`;
  const title=`<div class="page-head"><h1>${labels[name]}</h1><span class="text-muted">${esc(s.zone)}　·　單位 ${esc(currencyOf(s))}（${esc(symbolOf(s))}）</span></div>`;
  if(product==="game"&&tabs)return `<section class="native">${title}<div class="panel">${tabs}<div class="empty-box">此演示未接入遊戲資料。</div></div></section>`;
  const renderCell=(v,i,n)=>{
    const r=items[n];
    if(name==="betsSite"&&i===2)return `<td><button class="btn sm ghost" data-a="trace-order:${r.marketId}:${r.seq}:${r.u}">${esc(v)}</button></td>`;
    return "<td>"+esc(String(v))+"</td>";
  };
  return `<section class="native">${title}<div class="panel">${tabs}<form id="site-filter">
    ${input("start","開始日期","date")}${input("end","結束日期","date")}
    ${stat?"":input("user","會員帳號")+input("min",name==="ledgerSite"?"最小金額（不分收支）":"最小金額","number")+input("max","最大金額","number")}
    ${name==="betsSite"?input("q","題目或單號"):""}
    ${name==="ledgerSite"?input("ref","關聯單號")+'<label>帳變類型 <select name="type"><option value="">全部</option>'+[...new Set(s.ledger.map(x=>x.type))].map(t=>'<option value="'+esc(t)+'" '+(filters.type===t?'selected':'')+'>'+esc(t)+'</option>').join("")+'</select></label>':""}
    <button class="btn primary">搜尋</button><button class="btn" type="reset">重置</button></form>
    <div class="report-card">
    <div class="table-wrap"><table><thead><tr>${heads[name].map(h=>"<th>"+h+"</th>").join("")}</tr></thead><tbody>
    ${rows.slice(offset,offset+20).map((r,n)=>"<tr>"+r.map((v,i)=>renderCell(v,i,n+offset)).join("")+"</tr>").join("")||
      '<tr><td colspan="'+heads[name].length+'">查無資料</td></tr>'}</tbody></table></div>
    <p>共 ${rows.length} 筆　每頁 20 筆　<button class="btn" id="prev20" ${offset?"":"disabled"}>上一頁</button>　${1+offset/20}　<button class="btn" id="next20" ${offset+20<rows.length?"":"disabled"}>下一頁</button></p>
    </div></div></section>`;
}
export function bindReport(render){
  document.querySelectorAll("[data-report]").forEach(b=>b.onclick=()=>{
    clearReport();product=b.dataset.report;render();
  });
  const form=document.querySelector("#site-filter");
  if(!form)return;
  form.onsubmit=e=>{e.preventDefault();filters=Object.fromEntries(new FormData(form));offset=0;render()};
  form.onreset=e=>{e.preventDefault();clearReport();render()};
  document.querySelector("#prev20").onclick=()=>{offset-=20;render()};
  document.querySelector("#next20").onclick=()=>{offset+=20;render()};
}
