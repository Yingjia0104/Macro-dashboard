import test from 'node:test';
import assert from 'node:assert/strict';
let onInput;
globalThis.document={addEventListener:(type,fn)=>{if(type==='input')onInput=fn}};
globalThis.HTMLInputElement=class {};
const {spark}=await import('../charts.js');

test('navigator selects an arbitrary historical range and preserves it after refresh',()=>{
  const points=Array.from({length:101},(_,i)=>[new Date(Date.UTC(2026,0,1+i)).toISOString(),i+1]);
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
