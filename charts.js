const datasets=new Map(),windows=new Map(),overviewModes=new Map();
const stamp=(t,year=false,utc=false)=>new Date(t).toLocaleDateString('zh-CN',{timeZone:utc?'UTC':'Asia/Shanghai',...(year?{year:'numeric'}:{}),month:'2-digit',day:'2-digit'});
const isTreasury=key=>['DGS2','DGS5','DGS10','DFII10','T10YIE'].includes(key);
// Federal Reserve Board holiday observance, with observed data taking precedence.
function boardHolidays(y){
  const d=(m,n)=>Date.UTC(y,m,n), wd=t=>new Date(t).getUTCDay(), add=(t,n)=>t+n*864e5;
  const nth=(m,weekday,n)=>{let t=d(m,1);return add(t,(weekday-wd(t)+7)%7+(n-1)*7)};
  const last=(m,weekday)=>{let t=Date.UTC(y,m+1,0);return add(t,-(wd(t)-weekday+7)%7)};
  const fixed=(m,n)=>{let t=d(m,n),day=wd(t);return add(t,day===0?1:day===6?-1:0)};
  return [fixed(0,1),nth(0,1,3),nth(1,1,3),last(4,1),...(y>=2021?[fixed(5,19)]:[]),fixed(6,4),nth(8,1,1),nth(9,1,2),fixed(10,11),nth(10,4,4),fixed(11,25)];
}
function treasuryCoordinate(start,end,points){
  const day=864e5,first=Math.floor(start/day)*day,actual=new Set(points.map(([t])=>Math.floor(Date.parse(t)/day)*day));
  const years=new Set();for(let y=new Date(start).getUTCFullYear()-1;y<=new Date(end).getUTCFullYear()+1;y++)years.add(y);
  const holidays=new Set([...years].flatMap(boardHolidays));
  const positions=new Map();let count=0;
  for(let t=first;t<=end+day;t+=day){positions.set(t,count);let w=new Date(t).getUTCDay();if(w!==0&&w!==6&&(!holidays.has(t)||actual.has(t)))count++;}
  return t=>{const base=Math.floor(t/day)*day,w=new Date(base).getUTCDay(),open=w!==0&&w!==6&&(!holidays.has(base)||actual.has(base));return (positions.get(base)??0)+(open?(t-base)/day:0)};
}
const nfmt=x=>Number(x).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
function valid(points){return (points||[]).filter(p=>Number.isFinite(p[1])&&Number.isFinite(Date.parse(p[0]))).sort((a,b)=>Date.parse(a[0])-Date.parse(b[0]))}
function preview(points){const lo=Math.min(...points.map(p=>p[1])),hi=Math.max(...points.map(p=>p[1]));return points.map((p,i)=>`${i?'L':'M'}${((Date.parse(p[0])-Date.parse(points[0][0]))/(Date.parse(points.at(-1)[0])-Date.parse(points[0][0])||1)*100).toFixed(2)},${(hi===lo?12:21-(p[1]-lo)/(hi-lo)*18).toFixed(2)}`).join(' ')}
export function spark(points,key){
  const all=valid(points);datasets.set(key,all);
  if(all.length<2)return `<div class="mini-chart" data-chart="${key}">${draw(all,1,0,key)}</div><div class="navigator-empty">暂无可选区间</div>`;
  const total=Math.max(1,Math.ceil((Date.parse(all.at(-1)[0])-Date.parse(all[0][0]))/864e5));
  const full=overviewModes.get(key)==='full',max=full?total:Math.min(total,60);
  const old=windows.get(key)||{from:Math.min(10,max),to:0};
  const from=Math.max(1,Math.min(old.from,max)),to=Math.max(0,Math.min(old.to,from-1)),left=max-from,right=max-to;
  const pct=n=>(n/max*100).toFixed(3), cutoff=Date.parse(all.at(-1)[0])-max*864e5;
  const overview=all.filter(([t])=>Date.parse(t)>=cutoff);
  const mode=total>60?`<button type="button" class="navigator-mode" data-overview-key="${key}">${full?'查看近期 60 天':'查看全部历史'}</button>`:'';
  return `<div class="mini-chart" data-chart="${key}">${draw(all,from,to,key)}</div><div class="chart-navigator" data-navigator="${key}"><div class="navigator-caption"><span>选择时间区间</span><span data-range-label>${from-to} 天</span></div><div class="navigator-track"><svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path d="${preview(overview)}"/></svg><div class="navigator-selection" style="left:${pct(left)}%;right:${100-pct(right)}%"></div><input type="range" min="0" max="${max}" value="${left}" step="1" data-chart-range="${key}" data-edge="start" aria-label="${key}走势开始日期"><input type="range" min="0" max="${max}" value="${right}" step="1" data-chart-range="${key}" data-edge="end" aria-label="${key}走势结束日期"></div><div class="navigator-footer"><span>${full?'全部历史':`最近 ${max} 天`}</span>${mode}</div></div>`;
}
function draw(points,from,to,key){
  const days=from-to;
  const all=(points||[]).filter(x=>Number.isFinite(x[1])&&Number.isFinite(Date.parse(x[0]))).sort((a,b)=>Date.parse(a[0])-Date.parse(b[0]));
  const latest=all.length?Date.parse(all.at(-1)[0]):0,end=latest-to*864e5,start=latest-from*864e5,p=all.filter(x=>Date.parse(x[0])>=start&&Date.parse(x[0])<=end);
  if(!p.length)return '<div class="spark-empty">暂无走势</div>';
  const a=p.map(x=>x[1]),lo=Math.min(...a),hi=Math.max(...a);
  const treasury=isTreasury(key), marketWeekend=key==='RATIO';
  const weekendGaps=marketWeekend?all.slice(1).flatMap((q,i)=>{const before=Date.parse(all[i][0]),after=Date.parse(q[0]),gap=after-before,a=new Date(before).getUTCDay(),b=new Date(after).getUTCDay();return a===5&&(b===0||b===1)&&gap>=48*3600e3&&gap<=72*3600e3?[before]:[]}):[];
  const business=treasury?treasuryCoordinate(start,end,all):null;
  const coord=t=>treasury?business(t):t/864e5-weekendGaps.reduce((n,g)=>n+Math.max(0,Math.min(2,(t-g)/864e5)),0);
  const left=coord(start),right=coord(end),span=right-left||1;
  const x=t=>(coord(Date.parse(t))-left)/span*100,y=v=>hi===lo?24:42-(v-lo)/(hi-lo)*36;
  const color=p.length<2?'#55738f':p.at(-1)[1]>p[0][1]?'#c73b3f':p.at(-1)[1]<p[0][1]?'#16815e':'#55738f';
  const daily=p.every(([t])=>/^\d{4}-\d{2}-\d{2}$/.test(t)),gaps=p.slice(1).map((v,i)=>Date.parse(v[0])-Date.parse(p[i][0])).sort((a,b)=>a-b);
  const median=gaps[Math.floor(gaps.length/2)]||864e5,limit=daily?36*3600e3:Math.max(6*3600e3,median*3);
  const segments=p.slice(1).map((q,i)=>{const prior=p[i],missing=treasury?coord(Date.parse(q[0]))-coord(Date.parse(prior[0]))>1:(coord(Date.parse(q[0]))-coord(Date.parse(prior[0])))*864e5>limit,dash=missing?' stroke-dasharray="3 3"':'';return `<line x1="${x(prior[0]).toFixed(2)}" y1="${y(prior[1]).toFixed(2)}" x2="${x(q[0]).toFixed(2)}" y2="${y(q[1]).toFixed(2)}" stroke="${color}" stroke-width="1.8" vector-effect="non-scaling-stroke"${dash}/>`}).join('');
  const marker=v=>`<line x1="${x(v[0]).toFixed(2)}" y1="${y(v[1]).toFixed(2)}" x2="${x(v[0]).toFixed(2)}" y2="${y(v[1]).toFixed(2)}" stroke="${color}" stroke-width="4" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
  const dots=p.length<=10?p.map(marker).join(''):marker(p.at(-1));
  const fed=key==='FED25', offset=fed?0:8*3600e3;
  const showYear=days>300||new Date(start+offset).getUTCFullYear()!==new Date(end+offset).getUTCFullYear();
  const axis=v=>fed?nfmt(v).replace(/0$/,'')+'%':nfmt(v);
  const labels=hi===lo ? `<div class="mini-chart-label chart-mid">${axis(hi)}</div>`
    : `<div class="mini-chart-label chart-high">${axis(hi)}</div><div class="mini-chart-label chart-low">${axis(lo)}</div>`;
  return `${labels}<svg class="mini-plot" viewBox="0 0 100 46" preserveAspectRatio="none" role="img" aria-label="所选${days}天走势；${treasury?'休市日不占横轴，虚线表示缺少报价':'虚线表示观测间隔较长'}"><line x1="0" x2="100" y1="45" y2="45" stroke="#d4dfeb" vector-effect="non-scaling-stroke"/>${segments}${dots}</svg><div class="mini-chart-label chart-start">${stamp(start,showYear,fed)}</div><div class="mini-chart-label chart-end">${stamp(end,showYear,fed)}</div>`;
}
document.addEventListener('input',event=>{const node=event.target;if(!(node instanceof HTMLInputElement)||!node.dataset.chartRange)return;const key=node.dataset.chartRange,nav=node.closest('.chart-navigator'),start=nav.querySelector('[data-edge="start"]'),end=nav.querySelector('[data-edge="end"]'),max=Number(start.max);let left=Number(start.value),right=Number(end.value);if(left>=right){if(node===start){left=Math.max(0,right-1);start.value=left}else{right=Math.min(max,left+1);end.value=right}}const from=max-left,to=max-right;windows.set(key,{from,to});const chart=nav.parentElement.querySelector(`[data-chart="${key}"]`);if(chart)chart.innerHTML=draw(datasets.get(key),from,to,key);const selection=nav.querySelector('.navigator-selection');selection.style.left=`${left/max*100}%`;selection.style.right=`${100-right/max*100}%`;nav.querySelector('[data-range-label]').textContent=`${right-left} 天`});

export function setOverviewMode(key,full){
  if(full)overviewModes.set(key,'full');
  else {overviewModes.delete(key);const old=windows.get(key);if(old?.from>60)windows.set(key,{from:10,to:0});}
}
document.addEventListener('click',event=>{
  const button=event.target.closest?.('[data-overview-key]');if(!button)return;
  const key=button.dataset.overviewKey,nav=button.closest('.chart-navigator');
  const full=overviewModes.get(key)==='full';
  setOverviewMode(key,!full);
  const holder=document.createElement('div');holder.innerHTML=spark(datasets.get(key),key);
  const chart=nav.parentElement.querySelector(`[data-chart="${key}"]`);
  if(chart)chart.innerHTML=holder.querySelector('.mini-chart').innerHTML;
  nav.outerHTML=holder.querySelector('.chart-navigator').outerHTML;
});
