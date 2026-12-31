// An amount in Arabic words, for vouchers and invoices. Takes halalas.
const ONE = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const TEN = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'], HUN = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
const under = (n) => { const r = n % 100, p = []; if (n >= 100) p.push(HUN[Math.floor(n / 100)]); if (r && r < 20) p.push(ONE[r]); else if (r) { if (r % 10) p.push(ONE[r % 10]); p.push(TEN[Math.floor(r / 10)]); } return p.join(' و'); };
const big = (n, [one, two, few, many]) => { const r = n % 100; return n === 1 ? one : n === 2 ? two : `${under(n)} ${r >= 3 && r <= 10 ? few : r === 0 || r <= 2 ? one : many}`; };
export function words(h) {
  let n = Math.floor(h / 100); const c = h % 100, p = [];
  for (const [v, f] of [[1e9, ['مليار', 'ملياران', 'مليارات', 'مليارًا']], [1e6, ['مليون', 'مليونان', 'ملايين', 'مليونًا']], [1e3, ['ألف', 'ألفان', 'آلاف', 'ألفًا']]]) { const k = Math.floor(n / v); if (k) p.push(big(k, f)); n %= v; }
  if (n) p.push(under(n)); const r = Math.floor(h / 100) % 100; let s = p.length ? p.join(' و').replace(/(ألف|مليون|مليار|مائت)ان$/, '$1ا').replace(/(ألف|مليون|مليار)ًا$/, '$1') : 'صفر';
  if (Math.floor(h / 100) === 1) s = 'ريال واحد'; else if (Math.floor(h / 100) === 2) s = 'ريالان'; else s += r >= 3 && r <= 10 ? ' ريالات' : r >= 11 ? ' ريالًا' : ' ريال';
  return `فقط ${s}${c ? ` و${under(c)} هللة` : ''} لا غير`;
}
