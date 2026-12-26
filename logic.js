export function delta(value,base,isRate=false){if(!Number.isFinite(value)||!Number.isFinite(base))return NaN;if(isRate)return (value-base)*100;return base!==0?(value/base-1)*100:NaN}
export function metalChange(points,days){if(points.length<2)return NaN;const end=Date.parse(points.at(-1)[0]),target=end-days*864e5;if(!Number.isFinite(end))return NaN;const old=points.filter(x=>Date.parse(x[0])<=target).at(-1);return old&&target-Date.parse(old[0])<=6*3600e3?delta(points.at(-1)[1],old[1],false):NaN}

// Both feeds quote the same Polymarket +25 bp contract in percent.
export function fedPricing(daily, hourly) {
  const meeting = daily?.meeting || hourly?.meeting;
  const valid = rows => (rows || []).filter(([date, value]) =>
    Number.isFinite(Date.parse(date)) && Number.isFinite(value) && value >= 0 && value <= 100
  ).sort((a,b) => Date.parse(a[0]) - Date.parse(b[0]));
  const days = valid(daily?.history);
  const hours = meeting && hourly?.meeting === meeting ? valid(hourly.points) : [];
  const useHours = hours.length > 1 && (!days.length || Date.parse(hours.at(-1)[0]) >= Date.parse(days.at(-1)[0]));
  const points = useHours ? hours : days;
  const [asOf, probability] = points.at(-1) || [];
  function compare(period) {
    if (!asOf) return {period};
    const target = Date.parse(asOf) - period * 864e5;
    const day = new Date(target).toISOString().slice(0,10);
    // Prefer a nearby hourly quote. A daily fallback must match the target UTC date.
    const sample = useHours && hours.findLast(([time]) => {
      const gap = target - Date.parse(time);
      return gap >= 0 && gap <= 3600e3 && time.slice(0,10) === day;
    });
    const base = sample || days.findLast(([time]) => time === day);
    if (!base) return {period, date:day};
    return {period, date:base[0], prior:base[1], change:+(probability - base[1]).toFixed(2)};
  }
  return {meeting, points, asOf, probability, comparisons:[compare(1),compare(5)]};
}
