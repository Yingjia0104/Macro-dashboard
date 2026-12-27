import test from 'node:test';
import assert from 'node:assert/strict';
import {ratesCommentary} from '../rates-commentary.js';
const dates=['2026-12-17','2026-12-18','2026-12-21','2026-12-22','2026-12-23','2026-12-24'];
const series=Object.fromEntries(Object.entries({DGS2:[4.81,4.81,4.86,4.85,4.86,4.85],DGS5:[4.82,4.82,4.86,4.86,4.87,4.86],DGS10:[4.99,4.98,5.02,5.02,5.03,5.04]}).map(([id,values])=>[id,{points:dates.map((d,i)=>[d,values[i]])}]));
test('summarizes daily and five-day moves without repeating yield values',()=>{
 const result=ratesCommentary(series,{text:'通胀数据高于预期，市场延续加息定价。',sourceUrl:'https://example.com/news'},{name:'Nonfarm Payrolls (Employment Situation)'});
 assert.match(result.text,/最新一天短端回落、长端上行，曲线走陡/);
 assert.match(result.text,/最近五天短端和长端收益率均上行/);
 assert.match(result.text,/10 年期收益率持续处于 5% 上方/);
 assert.match(result.text,/后续关注非农就业报告/);
 assert.doesNotMatch(result.text,/4\.85|5\.04|19bp|2026/);
});
test('uses only available dates and does not invent long-term or event context',()=>{
 const short=Object.fromEntries(Object.entries(series).map(([k,v])=>[k,{points:v.points.slice(-2)}]));
 const result=ratesCommentary(short,null,null);assert.ok(result);assert.doesNotMatch(result.text,/最近五天|持续处于|后续关注/);
});
