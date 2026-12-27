// Editorial corrections preserve the original saved research record and its snapshot.
const corrections = {
  '2026-12-24': {
    treasuryAnalysis: {
      text: '通胀数据高于预期，市场延续对美联储进一步加息的定价。',
      sourceName: 'Reuters · 12 月 23 日美债报道',
      sourceUrl: 'https://www.fidelity.com/news/article/us-markets/202612231435RTRSNEWSCOMBINED_L6N47Y0T2_1',
    },
  },
  '2026-11-25': {
    theme: '持续通胀与美联储加息预期主导贵金属交易。',
    gold: '11 月 25 日亚洲早盘，黄金和白银走低。美联储鹰派信号强化了 12 月加息预期，压制贵金属。',
    dollar: '11 月 25 日，美元指数下跌 0.11%；2 年期和 10 年期美债收益率分别下行 2bp 和 6bp。',
    drivers: [
      '美联储鹰派信号和 12 月加息预期：压制金银。',
      '10 月核心 PCE 同比升至 3.3%：通胀压力持续，市场关注政策路径。',
    ],
    additionalSources: [
      {name:'美国财政部',title:'每日国债收益率曲线',publishedAt:null,url:'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve'},
    ],
  },
};

// Omit unfinished statements; never turn a qualification into a stronger claim.
export function finishedText(value) {
  if (typeof value !== 'string') return '';
  return (value.match(/[^。！？\n]+[。！？]?/g) || [])
    .filter(sentence => !/待核验|待确认|待补充|未充分解释|无法确认|需进一步核验/.test(sentence))
    .join('').trim();
}

export function presentRecord(record) {
  const correction = corrections[record.date] || {};
  const result = {...record, ...correction};
  result.theme = finishedText(result.theme);
  const notes=['报价为不同时间的盘中观察。','美元为盘中观察，收益率为财政部日度数据。','两种口径下，10 年期收益率的变动方向不同。'];
  result.methodNotes=[];
  for(const key of ['gold','dollar']){
    let value=finishedText(result[key]);
    for(const note of notes)if(value.includes(note)){result.methodNotes.push(note);value=value.replace(note,'').trim()}
    result[key]=value.replaceAll('美国财政部日度平价收益率曲线显示','美国财政部数据显示');
  }
  result.drivers = (result.drivers || []).map(finishedText).filter(Boolean);
  result.sources = [...(record.sources || []), ...(correction.additionalSources || [])];
  return result;
}
