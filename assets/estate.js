// 국토부 공개 실거래. 금액은 만원, 최근 자료는 계약일 내림차순이다.
const types = ["매매", "전세", "월세"];
const shortDate = n => String(n).replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3");
const dayNumber = s => Number(s.replaceAll("-", ""));
const amount = value => {
  if (value == null || !Number.isFinite(value)) return "—";
  const n = Math.round(Math.abs(value)), rest = n % 10000;
  return (value < 0 ? "−" : "") + (n >= 10000 ? Math.floor(n/10000)+"억" : "") +
    (rest || !n ? (n >= 10000 ? " " : "")+rest.toLocaleString("ko-KR")+"만" : "");
};
const text = s => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const clean = s => s.replace(/\s+/g,"").toLowerCase();
const number = n => n.toLocaleString("ko-KR");
const ratio = v => v == null ? "—" : (v > 0 ? "+" : "") + v.toFixed(1)+"%";
const average = (sum,count) => count ? sum/count : null;
const menu = ["trades","weekly","analysis","map"];
let root, page, data, ready, selected, size, map, layer;
let historyCache = new Map(), chartToken = 0;
let pageNo=0, kind=-1, period=7, chartMode="gap", years=3;
const $ = id => root.getElementById(id);
const options = (items, all) => '<option value="">'+all+'</option>'+items.map(n=>'<option>'+text(n)+'</option>').join("");
const chips = (id,labels) => '<div class="choices" id="'+id+'">'+labels.map((label,i)=>'<button type="button" value="'+i+'">'+label+'</button>').join("")+'</div>';
function select(id,i){
  for(const b of $(id).children)b.setAttribute("aria-pressed",Number(b.value)===i);
}
function bind(id,fn){
  $(id).onclick=e=>{
    const b=e.target.closest("button");
    if(b){ select(id,+b.value);fn(+b.value); }
  };
}
async function get(url,format="json"){
  const r=await fetch(url,{cache:"no-cache"});
  if(!r.ok)throw Error(url+" "+r.status);
  return r[format]();
}
function setup(host){
  root=host.attachShadow({mode:"open"});
  root.innerHTML=`
  <link rel="stylesheet" href="assets/estate.css?v=20261230">
  <div class="head"><h2>부동산</h2><nav>${menu.map((m,i)=>'<a href="#estate/'+m+'">'+['실거래','주간 차트','단지 분석','지도'][i]+'</a>').join("")}</nav></div>
  <div id="message" role="status"></div>
  <div id="trades" hidden>
    <section>
      <div class="row"><h3>아파트 실거래</h3><small id="scope"></small></div>
      <div id="counts"></div>
      <div class="filters">
        <select id="city" aria-label="시도"></select><select id="district" aria-label="시군구"></select>
        <input id="query" type="search" placeholder="단지명 또는 동 검색 · 예) 헬리오시티" aria-label="단지명 또는 동">
        <button id="reset">초기화</button>
      </div>
      <div class="row"><div class="row"><small>임대차 계약</small>
        ${chips("lease",["모두","신규","갱신"])}<label><input type="checkbox" id="direct"> 직거래 제외</label></div>
        ${chips("period",["1일","1주","1개월","3개월","기간 설정"])}</div>
      <div class="row" id="custom" hidden><input id="from" aria-label="시작일" type="date">–<input id="to" aria-label="종료일" type="date"></div>
    </section>
    <section><div class="row"><h3 id="found"></h3><select id="sort" aria-label="거래 정렬">
      <option value="latest">최신 계약순</option><option value="volume">단지 거래 많은 순</option>
      <option value="up">상승액 큰 순</option><option value="down">하락액 큰 순</option>
      <option value="rateUp">상승률 큰 순</option><option value="rateDown">하락률 큰 순</option>
      <option value="price">매매가·보증금 높은 순</option></select></div>
      <p id="stats"></p><div id="list"></div>
      <div class="pager"><button id="prev">이전</button><span id="pageNo"></span><button id="next">다음</button></div>
      <small>직전가는 조회 자료 내 같은 단지·전용면적·거래유형의 이전 계약일 평균입니다. 월세는 보증금이 같은 경우에만 월 임대료를 비교합니다. 층과 계약 조건은 다를 수 있습니다.</small>
    </section>
  </div>
  <div id="weekly" hidden></div>
  <div id="shared" hidden>
   <section>
    <div class="filters"><input type="search" id="lookup" aria-label="단지 찾기" placeholder="단지명 또는 주소로 찾기">
    <select id="matches" aria-label="검색된 단지"></select></div>
    <div id="mapFilters" class="row" hidden><label><input type="checkbox" id="large"> 300세대 이상</label>
    <label><input type="checkbox" id="old"> 준공 30년 이상</label>
    <select id="status" aria-label="모델 대비 상태"><option value="">모든 단지</option><option value="high">모델보다 높음</option><option value="low">모델보다 낮음</option><option value="near">±10% 이내</option></select></div>
    <details id="assumptions"><summary>임대수익 비교 모델 · 가정 변경</summary>
      <div class="row"><label>보증금 전환율(연 %) <input type="number" id="conversion" min="0.1" max="30" step="0.1" value="5"></label>
      <label>요구수익률(연 %) <input type="number" id="yield" min="0.1" max="30" step="0.1" value="3.5"></label></div>
      <p>비교가격은 (월세 평균 × 12 + 월세 보증금 평균 × 전환율) ÷ 요구수익률입니다. 월세가 없을 때는 전세 평균 × 전환율 ÷ 요구수익률로 계산합니다. 두 비율은 사용자가 바꾸는 가정이며 과거에도 동일하게 적용합니다. 비용·세금·공실·시세 상승은 반영하지 않습니다.</p>
    </details>
   </section>
   <div id="analysis" hidden>
    <section><div class="row"><h3 id="name"></h3><button id="locate">지도에서 보기</button></div>
      <p id="address"></p><div id="sizes" class="choices"></div>
      <div class="row">${chips("metric",["매매·전세 차이","매매","전세","월세","임대수익 비교"])}${chips("years",["2년","3년","5년","10년"])}</div>
      <div id="graph"></div><div id="readout" aria-live="polite"></div><p id="coverage"></p>
    </section>
    <section><h3>최근 계약 내역</h3><div id="recent"></div><button id="allTrades">실거래에서 전체 보기</button></section>
   </div>
   <section id="map" hidden><div class="row"><h3>단지 지도</h3><small id="mapInfo"></small></div>
     <p>최근 자료에서 매매와 임대차가 모두 있는 면적 중 매매가 가장 많은 면적을 비교합니다. <span class="up">● 모델 대비 +10% 초과</span>　<span class="down">● −10% 미만</span>　● ±10% 이내　○ 비교 불가</p>
     <div id="canvas"></div><div id="mapDetail"></div>
     <small>지도 위치와 세대수는 <a href="https://www.k-apt.go.kr/" target="_blank" rel="noopener">K-apt</a> 단지 자료와 지번이 연결된 경우에만 표시합니다. 연식은 재건축 확정 여부를 뜻하지 않습니다.</small>
   </section>
  </div>
  <footer id="source" hidden><a href="https://rt.molit.go.kr/pt/xls/xls.do" target="_blank" rel="noopener">국토교통부 실거래가 공개시스템 ↗</a>
   <span id="stamp"></span><br>계약일 기준 검색 결과로, 신고일 기준 공식 거래량과 다릅니다. 최근 계약은 신고 지연과 해제에 따라 달라집니다. 해제된 매매는 제외합니다.</footer>`;
  bind("lease",i=>{lease=i;filter()});
  bind("period",i=>{period=[1,7,30,91,0][i];$("custom").hidden=!!period;filter()});
  $("city").onchange=()=>{districts();filter()};
  for(const id of ["district","direct","from","to","sort"])$(id).onchange=()=>filter();
  let timer;
  $("query").oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>filter(),150)};
  $("reset").onclick=()=>reset();
  $("prev").onclick=()=>paginate(-1);
  $("next").onclick=()=>paginate(1);
  $("lookup").oninput=()=>findNames(true);
  $("matches").onchange=()=>choose(+$("matches").value);
  for(const id of ["large","old","status"])$(id).onchange=()=>findNames();
  for(const id of ["yield","conversion"])$(id).onchange=()=>{
    if(!$(id).checkValidity()||!$(id).value){$(id).value=id==="yield"?3.5:5}
    if(positions)calculateMap();
    findNames();
    if(page==="analysis")renderDetail();
  };
  $("locate").onclick=()=>navigate("map",selected);
  $("allTrades").onclick=()=>navigate("trades",selected);
  bind("metric",i=>{chartMode=["gap","sale","jeonse","rent","model"][i];renderDetail()});
  bind("years",i=>{years=[2,3,5,10][i];renderDetail()});
  select("years",1);select("metric",0);
}
let lease=0,rows=[],exact=null,counts=[],complexes,positions,byId,searchKeys,cities,gu,prior,allPrior,brokerPrior;
function init(payload){
  data=payload;complexes=data.complexes;
  cities=[];gu=[];byId=complexes.map(()=>[]);
  searchKeys=complexes.map(([addr,lot,name],id)=>{
    const parts=addr.split(" ");
    cities.push(parts[0]);
    gu.push(parts[0]==="세종특별자치시"?"세종시":parts.slice(1,parts[2]?.endsWith("구")&&parts[1].endsWith("시")?3:2).join(" "));
    return clean(name+" "+addr+" "+lot+" "+parts.at(-1).replace(/동$/,"")+name);
  });
  data.trades.forEach(r=>byId[r[0]].push(r));
  allPrior=previousPrices(false);
  $("city").innerHTML=options([...new Set(cities)].sort(),"전국");
  for(const id of ["from","to"]){$(id).min=data.start;$(id).max=data.end}
  $("from").value=data.start;$("to").value=data.end;
  $("stamp").textContent=data.start+" ~ "+data.end+" 계약 · "+new Date(data.collected).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})+" 수집";
  selected=complexes.findIndex(c=>c[2]==="헬리오시티"&&c.length>5);
  if(selected<0)selected=complexes.findIndex(c=>c.length>5);
  reset();
}
function previousPrices(brokerOnly){
  const prices=new Map();
  for(const list of byId){
    const prev=new Map();
    for(let i=list.length-1;i>=0;i--){
      const row=list[i], [,day,k,m,,p,r]=row;
      if(brokerOnly&&row[7]===1)continue;
      const key=k+"-"+m+"-"+(k===2?p:"");
      if(!prev.has(key))prev.set(key,{day,n:0,sum:0,price:null});
      const a=prev.get(key);
      if(a.day!==day){a.price=a.sum/a.n;a.n=0;a.sum=0;a.day=day}
      if(a.price)prices.set(row,a.price);
      a.sum+=k===2?r:p;a.n++;
    }
  }
  return prices;
}
function districts(){
  const c=$("city").value;
  $("district").innerHTML=options([...new Set(gu.filter((g,i)=>cities[i]===c))].sort(),"시·군·구 전체");
  $("district").disabled=!c;
}
function reset(id=null){
  exact=id;lease=0;kind=-1;period=id==null?7:91;
  $("city").value=id==null?"":cities[id];districts();
  $("district").value=id==null?"":gu[id];$("query").value=id==null?"":complexes[id][2];
  $("sort").value="latest";$("direct").checked=false;$("custom").hidden=true;
  select("lease",0);select("period",id==null?1:3);
  filter();
}
const diff=r=>prior.has(r)?(r[2]===2?r[6]:r[5])-prior.get(r):null;
const pct=r=>prior.has(r)?100*diff(r)/prior.get(r):null;
function filter(reuse=false){
  if(!data)return;
  const from=period?new Date(Date.parse(data.end)-(period-1)*86400000).toISOString().slice(0,10):$("from").value;
  const to=period?data.end:$("to").value;
  const query=clean($("query").value), city=$("city").value, district=$("district").value;
  if(exact!=null&&(clean(complexes[exact][2])!==query||cities[exact]!==city||gu[exact]!==district))exact=null;
  if(!reuse){
    const ids=complexes.map((c,i)=>(exact==null||i===exact)&&(!city||cities[i]===city)&&(!district||gu[i]===district)&&searchKeys[i].includes(query));
    const lo=dayNumber(from),hi=dayNumber(to),exclude=$("direct").checked;
    prior=exclude?(brokerPrior??=previousPrices(true)):allPrior;
    counts=[0,0,0];baseRows=[];
    if(from&&to&&from<=to)for(const r of data.trades){
      if(r[1]<lo)break;
      if(!ids[r[0]]||r[1]>hi||(exclude&&r[7]===1)||(lease&&r[7]!==lease+1))continue;
      counts[r[2]]++;baseRows.push(r);
    }
    $("scope").textContent=from&&to&&from<=to?"계약일 "+from+" ~ "+to:"조회 기간을 확인해 주세요.";
  }
  $("counts").innerHTML=["전체",...types].map((label,i)=>'<button aria-pressed="'+(kind===i-1)+'" value="'+(i-1)+'">'+label+'<strong>'+number(i?counts[i-1]:baseRows.length)+'건</strong></button>').join("");
  $("counts").onclick=e=>{const b=e.target.closest("button");if(b){kind=+b.value;filter(true)}};
  rows=baseRows.filter(r=>kind===-1||r[2]===kind);
  const sort=$("sort").value;
  if(sort==="volume"){
    const freq=new Map();
    for(const r of rows)freq.set(r[0],(freq.get(r[0])||0)+1);
    rows.sort((a,b)=>freq.get(b[0])-freq.get(a[0])||a[0]-b[0]);
  }else if(sort==="price")rows.sort((a,b)=>b[5]-a[5]);
  else if(sort!=="latest"){
    const fn=sort.startsWith("rate")?pct:diff,dir=sort.toLowerCase().endsWith("down")?1:-1;
    rows.sort((a,b)=>Number(!prior.has(a))-Number(!prior.has(b))||dir*(fn(a)-fn(b)));
  }
  $("found").textContent=(types[kind]||"전체")+" "+number(rows.length)+"건";
  let up=0,down=0;
  for(const r of rows){if(diff(r)>0)up++;else if(diff(r)<0)down++}
  $("stats").textContent="직전 대비 상승 "+number(up)+"건 · 하락 "+number(down)+"건 · 보합 또는 비교 자료 없음 "+number(rows.length-up-down)+"건";
  pageNo=0;paginate(0);
}
let baseRows=[];
function renderRows(el,list){
  el.innerHTML=list.map(r=>{
    const [id,day,k,m,f,p,rent,flag]=r,c=complexes[id],change=diff(r);
    return '<button class="trade" data-id="'+id+'" data-size="'+Math.floor(m)+'"><span>'+shortDate(day)+'<small>'+types[k]+' '+["","직거래","신규","갱신"][flag]+'</small></span><span><b>'+text(c[2])+'</b><small>'+text(c[0])+'</small></span><span>'+m+'㎡ · '+text(f)+'층</span><span><b>'+amount(p)+(rent?" / "+amount(rent):"")+'</b><small class="'+(change>0?'up':change<0?'down':'')+'">'+(change==null?'직전가 없음':(change>0?'+':'')+amount(change)+' ('+ratio(pct(r))+')')+'</small></span></button>';
  }).join("")||'<p>조건에 맞는 공개 내역이 없습니다.</p>';
  el.onclick=e=>{const b=e.target.closest("button");if(b)navigate("analysis",+b.dataset.id,+b.dataset.size)};
}
function paginate(step){
  pageNo+=step;
  renderRows($("list"),rows.slice(pageNo*20,pageNo*20+20));
  $("pageNo").textContent=(pageNo+1)+" / "+Math.max(1,Math.ceil(rows.length/20));
  $("prev").disabled=!pageNo;$("next").disabled=(pageNo+1)*20>=rows.length;
  if(step)$("found").scrollIntoView();
}

// [월, 면적대, 매매 건수·합계, 전세 건수·합계, 월세 건수·보증금 합계·월세 합계]
function aggregate(list,monthly){
  const groups=new Map();
  for(const [,day,k,m,,price,rent,flag] of list){
    if(flag===1)continue;
    const month=monthly?Math.floor(day/100):0, area=Math.floor(m), key=month*10000+area;
    if(!groups.has(key))groups.set(key,[month,area,0,0,0,0,0,0,0]);
    const agg=groups.get(key);
    agg[2+k*2]++;agg[3+k*2]+=price;agg[8]+=rent;
  }
  return [...groups.values()];
}
function values([month,area,n,s,nj,j,nr,d,r]){
  const sale=average(s,n),jeonse=average(j,nj),rent=average(r,nr);
  const conv=Number($("conversion").value)/100,required=Number($("yield").value)/100;
  const model=nr?(rent*12+conv*d/nr)/required:nj?jeonse*conv/required:null;
  return {month,area,sale,jeonse,rent,model,n,nj,nr,delta:sale&&model?100*(sale/model-1):null};
}
function calculateMap(){
  positions=complexes.map((c,i)=>{
    if(!c[5])return null;
    const choices=aggregate(byId[i],false).map(values);
    choices.sort((a,b)=>Number(b.delta!=null)-Number(a.delta!=null)||b.n-a.n||b.nj+b.nr-a.nj-a.nr);
    const best=choices[0]||{};
    const status=best.delta==null?'none':best.delta>10?'high':best.delta< -10?'low':'near';
    return {...best,status,id:i};
  });
}
function matchesFilter(id){
  if(page!=="map")return true;
  const c=complexes[id];
  return !!positions[id]&&(!$("large").checked||c[7]>=300)&&
    (!$("old").checked||(+c[3]>0&&Number(data.end.slice(0,4))-Number(c[3])>=30))&&
    (!$("status").value||positions[id].status===$("status").value);
}
function findNames(auto=false){
  const q=clean($("lookup").value);
  const exactNames=[],prefix=[],other=[];
  for(let i=0;i<complexes.length;i++){
    if(!searchKeys[i].includes(q)||!matchesFilter(i))continue;
    const name=clean(complexes[i][2]);
    (name===q?exactNames:name.startsWith(q)?prefix:other).push(i);
    if(!q&&prefix.length===100)break;
  }
  const ids=[...exactNames,...prefix,...other].slice(0,100);
  if(!auto&&matchesFilter(selected)&&searchKeys[selected].includes(q)&&!ids.includes(selected))ids.unshift(selected);
  $("matches").replaceChildren(...ids.map(i=>new Option(complexes[i][2]+" · "+complexes[i][0]+" "+complexes[i][1],i)));
  $("analysis").hidden=page!=="analysis"||!ids.length;
  if(!ids.length){
    chartToken++;
    $("matches").add(new Option("검색 결과 없음",""));
    if(page==="map")$("mapDetail").textContent="일치하는 단지가 없습니다.";
  }else if(auto)choose(ids[0]);
  else if(!ids.includes(selected)){
    selected=ids[0];size=null;
  }
  else $("matches").value=selected;
  if(page==="map"){
    if(ids.length)pointDetail(selected);
    paintMap();
  }
}
function choose(id){
  selected=id;size=null;
  if(page==="map")focusPoint(id);else renderDetail();
}
function navigate(view,id,m){
  selected=id;size=m;
  $("lookup").value="";
  if(view==="trades")reset(id);
  if(view==="map"){
    $("status").value="";$("large").checked=$("old").checked=false;
  }
  if(page===view)refresh();
  else location.hash="estate/"+view;
  window.scrollTo(0,0);
}
async function renderDetail(){
  if($("analysis").hidden)return;
  const id=selected, c=complexes[id],uid=c[4],token=++chartToken;
  $("name").textContent=c[2];
  $("address").textContent=c[0]+" "+c[1]+" · "+c[3]+"년 준공"+(c[7]?" · "+number(c[7])+"세대":"");
  $("locate").disabled=!c[5];
  $("locate").textContent=c[5]?"지도에서 보기":"좌표 미제공";
  $("graph").textContent="계약을 월별로 정리 중입니다.";
  $("readout").replaceChildren();$("sizes").replaceChildren();$("recent").replaceChildren();
  const long=c[0].startsWith("서울특별시 ")||c[0].startsWith("경기도 용인시 수지구 ");
  let archive=[],failed=false;
  if(long){
    const part=uid.slice(0,2);
    if(!historyCache.has(part))historyCache.set(part,get("data/apt_months/"+part+".json"));
    try{archive=(await historyCache.get(part))[uid]||[]}
    catch{failed=true;historyCache.delete(part)}
  }
  if(token!==chartToken||page!=="analysis")return;
  const all=[...archive,...(data.rollup?.[uid]||[]),...aggregate(byId[id],true)];
  const areas=[...new Set([...all.map(a=>a[1]),...byId[id].map(r=>Math.floor(r[3]))])].sort((a,b)=>a-b);
  if(!areas.includes(size)){
    const ranked=aggregate(byId[id],false).sort((a,b)=>Number(b[2]&&b[4]?1:0)-Number(a[2]&&a[4]?1:0)||b[2]-a[2]);
    size=ranked[0]?.[1]??areas[0];
  }
  $("sizes").innerHTML=areas.map(a=>'<button value="'+a+'">'+a+'㎡대</button>').join("");
  select("sizes",size);
  bind("sizes",v=>{size=v;renderDetail()});
  const sums=new Map();
  for(const row of all){
    if(row[1]!==size)continue;
    const month=row[0];
    if(!sums.has(month))sums.set(month,row.slice());
    else for(let i=2;i<9;i++)sums.get(month)[i]+=row[i];
  }
  const current=Number(data.end.slice(0,4))*100+Number(data.end.slice(5,7));
  const monthly=[...sums.values()].filter(a=>a[0]>current-years*100).sort((a,b)=>a[0]-b[0]).map(values);
  const recent=byId[id].filter(r=>Math.floor(r[3])===size);
  renderRows($("recent"),recent.slice(0,12));
  $("coverage").textContent=(failed?"장기 자료를 불러오지 못했습니다. ":"")+
    (archive.length?"서울·용인 수지구 장기 자료와 최근 계약을 합산합니다. ":"최근 수집 기간의 계약만 제공합니다. ")+
    "전용면적은 1㎡ 단위로 묶었으며 월평균은 직거래와 해제 건을 제외합니다.";
  graph(monthly);
}
function graph(series){
  const gap=chartMode==="gap",model=chartMode==="model",rent=chartMode==="rent";
  const rows=series.filter(a=>gap?a.sale&&a.jeonse:model?a.sale||a.model:a[chartMode]!=null);
  if(!rows.length){
    $("graph").textContent=gap?"같은 달에 매매와 전세가 모두 있는 자료가 없습니다. 매매 또는 전세를 선택해 보세요.":"해당 면적과 기간에 비교할 수 있는 자료가 없습니다.";
    return;
  }
  const monthIndex=v=>Math.floor(v/100)*12+v%100;
  const first=monthIndex(rows[0].month),span=monthIndex(rows.at(-1).month)-first+1;
  const max=Math.max(1,...rows.flatMap(r=>gap?[r.sale,r.jeonse]:model?[r.sale,r.model]:[r[chartMode]]))*1.08;
  const w=Math.max(285,$("graph").clientWidth),h=282,x=r=>58+(monthIndex(r.month)-first+.5)*(w-72)/span;
  const y=v=>h-30-v*(h-45)/max;
  const bw=Math.min(45,.76*(w-72)/span), colors=["#305ccd","#e07b24"];
  const monthStr=r=>String(r.month).slice(0,4)+"."+String(r.month).slice(-2);
  let svg="";
  for(let i=0;i<=4;i++){
    const v=max*i/4;
    svg+='<path stroke="#e3e8ef" d="M54 '+y(v)+'H'+(w-6)+'"/><text x="48" y="'+(y(v)+4)+'" text-anchor="end">'+(rent?Math.round(v)+"만":(v/10000).toFixed(1)+"억")+'</text>';
  }
  let prev=-Infinity;
  for(const r of rows){
    if(x(r)-prev>66){prev=x(r);svg+='<text x="'+Math.min(x(r),w-28)+'" y="275" text-anchor="middle">'+monthStr(r)+'</text>'}
    if(gap){
      const bar=(a,b,c)=>'<rect x="'+(x(r)-bw/2)+'" y="'+y(b)+'" width="'+bw+'" height="'+(y(a)-y(b))+'" fill="'+c+'"/>';
      svg+=bar(0,Math.min(r.sale,r.jeonse),"#e07b24")+bar(Math.min(r.sale,r.jeonse),Math.max(r.sale,r.jeonse),r.sale>=r.jeonse?"#305ccd":"#a73744");
    }
  }
  if(!gap)for(const [i,key] of (model?["sale","model"]:[chartMode]).entries()){
    const valid=rows.filter(r=>r[key]!=null);
    svg+='<polyline fill="none" stroke="'+colors[i]+'" stroke-width="2.5" points="'+valid.map(r=>x(r)+","+y(r[key])).join(" ")+'"/>';
    for(const r of valid)svg+='<circle cx="'+x(r)+'" cy="'+y(r[key])+'" r="2.6" fill="'+colors[i]+'"/>';
  }
  const legend=gap?"🟧 전세　🟦 매매−전세　🟥 전세 초과분 · 두 거래가 함께 있는 달만 표시":model?"🔵 매매 평균　🟠 임대수익 비교가격 · 가정은 위에서 변경":"월평균 "+({sale:"매매가",jeonse:"전세 보증금",rent:"월세금 (보증금 미조정)"})[chartMode];
  $("graph").innerHTML='<div class="row"><small>'+legend+'</small><small>'+monthStr(rows[0])+' – '+monthStr(rows.at(-1))+'</small></div><svg viewBox="0 0 '+w+' '+h+'" tabindex="0" aria-label="월별 추이, 방향키로 이동">'+svg+'<line stroke="#546479" y1="8" y2="252" stroke-dasharray="3 4"/></svg>';
  const node=$("graph").querySelector("svg"),line=node.querySelector("line");
  let cursor=rows.length-1;
  function display(index){
    cursor=index;
    const r=rows[cursor];
    line.setAttribute("x1",x(r));line.setAttribute("x2",x(r));
    $("readout").textContent=monthStr(r)+"　매매 "+amount(r.sale)+" ("+r.n+"건)　전세 "+amount(r.jeonse)+" ("+r.nj+"건)　"+
      (model?"비교가격 "+amount(r.model)+" · 차이 "+ratio(r.delta):rent?"월세 "+amount(r.rent)+" ("+r.nr+"건)":"매매−전세 "+amount(r.sale&&r.jeonse?r.sale-r.jeonse:null));
  }
  node.onpointermove=node.onpointerdown=e=>{
    const p=(e.clientX-node.getBoundingClientRect().left)*w/node.clientWidth;
    let i=0;while(i<rows.length-1&&p>(x(rows[i])+x(rows[i+1]))/2)i++;
    display(i);
  };
  node.onkeydown=e=>{if(["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();display(Math.min(rows.length-1,Math.max(0,cursor+(e.key==="ArrowLeft"?-1:1))))}};
  display(cursor);
}

function pointDetail(id){
  const c=complexes[id],p=positions[id];
  selected=id;
  $("mapDetail").innerHTML='<div class="row"><div><b>'+text(c[2])+'</b> · '+text(c[0])+" · "+(c[7]?number(c[7])+"세대":"세대수 미확인")+
    '<p>'+(p.area?p.area+'㎡대 · 매매 '+amount(p.sale)+' ('+p.n+'건) · 전세 '+amount(p.jeonse)+' ('+p.nj+'건) · 모델 '+amount(p.model)+' · 차이 '+ratio(p.delta):'비교 자료 없음')+
    '</p></div><div><button id="showList">실거래 보기</button> <button id="seeModel">단지 분석</button></div></div>';
  $("showList").onclick=()=>navigate("trades",id);
  $("seeModel").onclick=()=>{chartMode="model";select("metric",4);navigate("analysis",id,p.area)};
}
function focusPoint(id){
  if(!map||!positions[id])return;
  const c=complexes[id];
  map.setView([c[5],c[6]],16,{animate:false});
  pointDetail(id);paintMap();
}
function paintMap(){
  if(!map||!map.getZoom()||page!=="map")return;
  layer.clearLayers();
  const bounds=map.getBounds(),q=clean($("lookup").value);
  const points=positions.filter(p=>p&&matchesFilter(p.id)&&searchKeys[p.id].includes(q)&&bounds.contains([complexes[p.id][5],complexes[p.id][6]]));
  const buckets=new Map();
  for(const p of points){
    const c=complexes[p.id],pos=map.latLngToContainerPoint([c[5],c[6]]);
    const key=map.getZoom()<15?Math.floor(pos.x/42)+"-"+Math.floor(pos.y/42):p.id;
    if(!buckets.has(key))buckets.set(key,[]);
    buckets.get(key).push(p);
  }
  $("mapInfo").textContent="화면 내 "+number(points.length)+"개 단지 · "+data.start+" ~ "+data.end;
  for(const list of buckets.values()){
    const p=list.find(p=>p.id===selected)||list[0],c=complexes[p.id];
    const many=list.length>1;
    const shade=many?"#087262":({high:"#d34138",low:"#2162ce",near:"#66758e",none:"#fff"})[p.status];
    const icon=L.divIcon({className:"apt-dot",html:'<span style="background:'+shade+'">'+(many?list.length:"")+'</span>',iconSize:many?[30,30]:[17,17]});
    const marker=L.marker([c[5],c[6]],{icon,title:many?list.length+"곳":c[2]}).addTo(layer);
    marker.bindTooltip(many?list.length+"개 단지 · 확대":text(c[2])+" · "+ratio(p.delta));
    marker.on("click",()=>{
      if(many){map.setView(marker.getLatLng(),map.getZoom()+2);return}
      selected=p.id;pointDetail(p.id);if(![...$("matches").options].some(o=>+o.value===p.id))$("matches").add(new Option(c[2]+" · "+c[0],p.id));$("matches").value=p.id;
      marker.bindPopup('<b>'+text(c[2])+'</b><br>매매 '+amount(p.sale)+' · 모델 대비 '+ratio(p.delta)).openPopup();
    });
  }
}
async function mapView(){
  if(!positions)calculateMap();
  if(!map){
    const css=document.createElement("link");
    css.rel="stylesheet";css.href="assets/leaflet/leaflet.css";root.append(css);
    await import("./leaflet/leaflet.js");
    if(page!=="map")return;
    map=L.map($("canvas"),{scrollWheelZoom:false,zoomControl:true,maxZoom:19,minZoom:7});
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{
      maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    layer=L.layerGroup().addTo(map);
    map.on("moveend",paintMap);
  }
  map.invalidateSize();
  if(!matchesFilter(selected))selected=positions.find(p=>p&&matchesFilter(p.id))?.id??selected;
  findNames();if($("matches").value!=="")focusPoint(selected);
}
let weeklyLoaded=false;
async function weeklyView(){
  if(weeklyLoaded)return;
  const [template,json]=await Promise.all([get("scripts/real_estate_weekly.html","text"),get("data/real_estate_weekly.json","text")]);
  if(weeklyLoaded)return;
  const iframe=document.createElement("iframe");
  iframe.title="아파트 주간 가격동향";
  iframe.onload=()=>{
    const doc=iframe.contentDocument;
    const observer=new ResizeObserver(()=>{if(doc.body.offsetHeight)iframe.style.height=(doc.body.offsetHeight+24)+"px"});
    observer.observe(doc.body);
    doc.querySelector("#grid").addEventListener("click",()=>hostScroll());
  };
  iframe.srcdoc=template.replace("</style>","body{background:transparent}main{margin:8px auto;padding:0;max-width:none}</style>")
    .replace("__WEEKLY_DATA__",()=>JSON.stringify(JSON.parse(json)).replaceAll("<","\\u003c"));
  $("weekly").replaceChildren(iframe);
  weeklyLoaded=true;
}
function hostScroll(){window.scrollTo(0,0)}
async function refresh(){
  const active=page;
  $("message").textContent="공개 자료를 불러오고 있습니다.";
  for(const id of [...menu,"shared","source"])$(id).hidden=true;
  try{
    if(active==="weekly"){
      $("weekly").hidden=false;
      await weeklyView();
    }else{
      if(!ready)ready=get("data/apt_trades.json").then(init).catch(err=>{ready=null;throw err});
      await ready;
      if(active!==page)return;
      $("source").hidden=false;
      $("shared").hidden=active==="trades";
      $("mapFilters").hidden=active!=="map";
      $(active).hidden=false;
      if(active==="analysis"){findNames();await renderDetail()}
      if(active==="map")await mapView();
    }
    if(page===active)$("message").textContent="";
  }catch(err){
    console.error(err);
    if(page===active){
      $("message").innerHTML='자료를 불러오지 못했습니다. <button>다시 시도</button>';
      $("message").querySelector("button").onclick=refresh;
    }
  }
}
export function openEstate(host,view){
  if(!root){
    setup(host);
    window.addEventListener("resize",()=>{
      if(!host.hidden&&page==="analysis"&&data)renderDetail();
    });
  }
  page=menu.includes(view)?view:"trades";
  $("lookup").value="";
  host.ownerDocument.getElementById("estate-mode-link").hash="estate/"+page;
  root.querySelectorAll("nav a").forEach((a,i)=>{
    if(menu[i]===page)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");
  });
  hostScroll();
  refresh();
}
