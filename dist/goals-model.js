(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GoalsModel = factory();
})(globalThis, function () {
  'use strict';
  const within = (value,min,max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
  function calculate(p) {
    if (!p || !['male','female'].includes(p.sex) || !Number.isInteger(p.age) || !within(p.age,18,100) ||
      !within(p.height,120,230) || !within(p.weight,35,300) || ![1.2,1.375,1.55,1.725].includes(p.activity) ||
      !within(p.target,1000,6000)) return null;
    const resting = Math.round(10*p.weight + 6.25*p.height - 5*p.age + (p.sex==='male' ? 5 : -161));
    const maintenance = Math.round(resting * p.activity);
    return {resting,maintenance,deficit:maintenance-p.target};
  }
  function entry(date,intake,maintenance) {
    if (typeof date !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date+'T12:00:00Z')) || new Date(date+'T12:00:00Z').toISOString().slice(0,10)!==date ||
      !within(intake,0,20000) || !within(maintenance,500,15000)) return null;
    return {date,intake,maintenance};
  }
  function upsert(rows,row) {
    return [...rows.filter(old=>old.date!==row.date),row].sort((a,b)=>b.date.localeCompare(a.date));
  }
  function total(rows) {
    return {days:rows.length,deficit:Math.round(rows.reduce((sum,row)=>sum+row.maintenance-row.intake,0))};
  }
  return {calculate,entry,upsert,total};
});
