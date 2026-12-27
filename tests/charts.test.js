import test from 'node:test';
import assert from 'node:assert/strict';
let onInput;
globalThis.document={addEventListener:(type,fn)=>{if(type==='input')onInput=fn}};
globalThis.HTMLInputElement=class {};
const {spark,setOverviewMode}=await import('../charts.js');

test('navigator selects an arbitrary historical range and preserves it after refresh',()=>{
  const points=Array.from({length:101},(_,i)=>[new Date(Date.UTC(2026,0,1+i)).toISOString(),i+1]);
  assert.match(spark(points,'RANGE'),/max="60"/);
  assert.match(spark(points,'RANGE'),/查看全部历史/);
  setOverviewMode('RANGE',true);
  assert.match(spark(points,'RANGE'),/max="100"/);
  const start=new HTMLInputElement(),end=new HTMLInputElement(),chart={innerHTML:''},selection={style:{}},label={};
  Object.assign(start,{value:'20',max:'100',dataset:{chartRange:'RANGE'}});end.value='70';
  const nav={querySelector:s=>s.includes('start')?start:s.includes('end')?end:s==='.navigator-selection'?selection:label,parentElement:{querySelector:()=>chart}};
  start.closest=()=>nav;end.closest=()=>nav;onInput({target:start});
  assert.match(chart.innerHTML,/所选50天走势/);assert.equal(label.textContent,'50 天');
  assert.match(spark(points,'RANGE'),/value="20"/);
  start.value='80';onInput({target:start});assert.equal(start.value,69);assert.equal(label.textContent,'1 天');
});

test('chart labels include the year across a year boundary and empty data stays explicit',()=>{
  const html=spark([['2025-12-30',1],['2026-01-03',2]],'YEAR');
  assert.match(html,/2025\/12\/30/);assert.match(html,/2026\/01\/03/);
  assert.match(spark([],'EMPTY'),/暂无可选区间/);
});

test('Charts default to ten days while short histories use their available span',()=>{
  const points=Array.from({length:21},(_,i)=>[new Date(Date.UTC(2026,0,1+i)).toISOString(),i]);
  assert.match(spark(points,'FED25'),/data-range-label>10 天/);
  assert.match(spark(points,'YIELD'),/data-range-label>10 天/);
  assert.match(spark(points.slice(0,5),'SHORT'),/data-range-label>4 天/);
});

test('overview can switch between recent and full history without changing a recent selection',()=>{
  const points=Array.from({length:121},(_,i)=>[new Date(Date.UTC(2026,0,1+i)).toISOString(),i]);
  const recent=spark(points,'OVERVIEW');
  assert.match(recent,/max="60" value="50"/);
  setOverviewMode('OVERVIEW',true);
  const full=spark(points,'OVERVIEW');
  assert.match(full,/max="120" value="110"/);
  assert.match(full,/查看近期 60 天/);
  setOverviewMode('OVERVIEW',false);
  assert.match(spark(points,'OVERVIEW'),/max="60" value="50"/);
});

test('Treasury charts omit weekend spacing but keep missing weekday observations visible',()=>{
  const weekend=spark([['2026-12-18',4],['2026-12-21',5],['2026-12-22',6]],'DGS2');
  assert.doesNotMatch(weekend,/stroke-dasharray/);
  assert.match(weekend,/休市日不占横轴/);
  const missing=spark([['2026-12-21',4],['2026-12-23',5]],'DGS5');
  assert.match(missing,/stroke-dasharray/);
});


test('Treasury holidays compress while real missing weekdays remain dashed',()=>{
  const closed=spark([['2026-12-24',4],['2026-12-28',5]],'DGS10');
  assert.doesNotMatch(closed,/stroke-dasharray/);
  const absent=spark([['2026-12-22',4],['2026-12-24',5]],'DFII10');
  assert.match(absent,/stroke-dasharray/);
  const known=spark([['2026-07-02',4],['2026-07-03',5],['2026-07-06',6]],'T10YIE');
  assert.doesNotMatch(known,/stroke-dasharray/);
});

test('gold silver ratio removes the weekend closure while keeping weekday data gaps',()=>{
  const weekend=spark([['2026-12-18T22:00:00Z',80],['2026-12-21T00:00:00Z',81],['2026-12-21T01:00:00Z',82]],'RATIO');
  assert.doesNotMatch(weekend,/stroke-dasharray/);
  const missing=spark([['2026-12-22T01:00:00Z',80],['2026-12-22T02:00:00Z',81],['2026-12-22T03:00:00Z',81],['2026-12-22T04:00:00Z',81],['2026-12-22T12:00:00Z',82]],'OTHER');
  assert.match(missing,/stroke-dasharray/);
});
