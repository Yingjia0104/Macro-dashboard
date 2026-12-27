function describeMove(short,long){
  const word=n=>n>0?'上行':n<0?'回落':'持平';
  if(short>0&&long>0)return '短端和长端收益率均上行';
  if(short<0&&long<0)return '短端和长端收益率均回落';
  if(short===0&&long===0)return '短端和长端收益率基本持平';
  return `短端${word(short)}、长端${word(long)}`;
}
function focusEvent(event){
  const name=event?.name||'';
  if(/Nonfarm Payrolls/i.test(name))return '非农就业报告';
  if(/FOMC Rate Decision/i.test(name))return '美联储利率决议';
  if(/Personal Income and Outlays/i.test(name))return 'PCE 通胀数据';
  if(/^CPI \(/i.test(name))return 'CPI 通胀数据';
  return '';
}
export function ratesCommentary(series,analysis,event){
  const ids=['DGS2','DGS5','DGS10'],maps=ids.map(id=>new Map(series?.[id]?.points||[]));
  const dates=[...maps[0].keys()].filter(d=>maps.every(m=>Number.isFinite(m.get(d)))).sort();
  if(dates.length<2)return null;
  const latest=dates.at(-1), changes=(days)=>maps.map(m=>Math.round((m.get(latest)-m.get(dates.at(-(days+1))))*100));
  const one=changes(1),curve=one[2]-one[0],slope=curve>0?'曲线走陡':curve<0?'曲线趋平':'曲线斜率变化不大';
  const parts=[`最新一天${describeMove(one[0],one[2])}，${slope}`];
  if(dates.length>=6){const five=changes(5);parts.push(`最近五天${describeMove(five[0],five[2])}`)}
  let streak=0;for(let i=dates.length-1;i>=0&&maps[2].get(dates[i])>5;i--)streak++;
  if(streak>=3)parts.push('10 年期收益率持续处于 5% 上方');
  let text=parts.join('，')+'。';
  if(analysis?.text&&analysis?.sourceUrl)text+=analysis.text;
  const next=focusEvent(event);if(next)text+=`后续关注${next}对利率预期的影响。`;
  return {date:latest,text};
}
