import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const css = readFileSync(new URL('../src/app/admin/dashboard-compact.css', import.meta.url), 'utf8');
const source = readFileSync(new URL('../src/app/admin/page.tsx', import.meta.url), 'utf8');
const bandwidth = readFileSync(new URL('../src/components/dashboard/BandwidthMonitorCard.tsx', import.meta.url), 'utf8');

test('dashboard keeps all sections/actions and source uses balanced grid', () => {
  assert.equal((source.match(/<StatCard compact/g) || []).length, 5);
  assert.equal((source.match(/<MiniStat label=/g) || []).length, 6);
  assert.equal((source.match(/perm: '[^']+' \}/g) || []).length, 8);
  for (const key of ['paymentActivity', 'agentVoucherSales', 'newCustomers', 'Perlu Tindakan', 'Ringkasan Jaringan', 'Tren Keuangan']) {
    assert.ok(source.includes(key), key);
  }
  for (const key of ['lt-dashboard-primary', 'lt-dashboard-mini', 'lt-dashboard-network', 'lt-dashboard-finance', 'lt-dashboard-activities', 'lt-dashboard-actions']) {
    assert.ok(source.includes(key), key);
    assert.ok(css.includes(key), key);
  }
  for (const value of ['refetchInterval: POLL_MS', 'appendBandwidth(previous, data, t)', '[5, 15, 30]', 'stats?.rxAvg', 'stats?.txPeak']) {
    assert.ok(bandwidth.includes(value), value);
  }
  assert.ok(!source.includes('items-start lg:grid-cols-2'));
  assert.match(bandwidth, /action=\{<div className="lt-bandwidth-controls/);
  assert.match(bandwidth, /<RouterBandwidth key=\{router.id\}/);
  assert.match(bandwidth, /<LiveSeries key=\{active.name\}/);
  assert.match(css, /@container lt-bandwidth \(min-width: 600px\)/);
  assert.match(css, /\.lt-bandwidth-plot \{ height: 116px; \}/);
});

// Geometry fixture with the same grid, section header, badge, and list DOM
// structure as the React components. This checks real Chromium CSS layout,
// not the live Next.js dashboard, router connection, or business data.
test('Chromium aligned cards and overflow across desktop, tablet and phone content widths', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lt-dashboard-layout-'));
  const cases = [
    [1920,1600], [1600,1310], [1440,1150], [1366,1076], [1280,990],
    [1024,734], [768,720], [390,358], [320,288],
  ];
  const basic = `*{box-sizing:border-box}body{margin:0;font:14px/1.45 sans-serif;color:#111827;background:#fff}
  .ao-card,.ao-stat,.lt-ao-mini,.lt-ao-action{border:1px solid #aaa;border-radius:12px}
  .ao-card,.ao-stat{display:flex;flex-direction:column}
  header,header>div:first-child{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between}
  header>div:first-child{flex:1}header>div:last-child{flex-shrink:0}
  header+div{flex:1}h2,p,ul,dl{margin:0}ul{padding:0;list-style:none}
  .ao-tone-icon{display:inline-flex;align-items:center;max-width:100%;background:#818cf820}
  .rounded-full{border-radius:100px;padding:2px 10px}
  .lt-ao-mini,.lt-ao-action,.lt-bandwidth-controls label{display:flex;align-items:center;gap:8px}
  .lt-bandwidth-controls label{flex-wrap:wrap}.lt-bandwidth-controls select{min-width:0;max-width:100%}
  .lt-ao-action{justify-content:center;text-align:center} .dark{color:#e5e7eb;background:#111827}`;
  const section = (title, text) => `<section class="ao-card"><header><div><span class="ao-tone-icon">•</span><div style="min-width:0"><h2>${title}</h2><p>Deskripsi informasi</p></div></div><div><span class="ao-tone-icon rounded-full">1234567 Voucher Terjual</span></div></header><div>${text}</div></section>`;
  const bandwidthCard = '<section class="ao-card lt-dashboard-bandwidth"><header><div><span class="ao-tone-icon">•</span><div><h2>Bandwidth TX/RX</h2><p>RX masuk · TX keluar pada interface MikroTik</p></div></div><div><div class="lt-bandwidth-controls"><label>Router<select><option>Router sangat panjang untuk pengujian</option></select></label><label>Interface<select><option>Interface panjang untuk pengujian</option></select></label></div></div></header><div><div>RX 12 Mbps TX 4 Mbps • Live</div><div class="lt-bandwidth-plot">Chart region test</div><div>RX Avg · TX Avg</div></div></section>';
  const stat = (name) => `<div class="ao-stat"><div><span>•</span><p>${name}</p></div><p>Rp 99.999.999.999</p><p>Informasi bulanan</p></div>`;
  const dashboard = (viewport,width,theme) => `<div class="${theme}"><main data-viewport="${viewport}" data-width="${width}" style="width:${width}px" class="lt-dashboard-compact">
  <section class="ao-card ao-hero lt-dashboard-hero">Selamat malam, Super Administrator</section>
  <div class="lt-dashboard-grid lt-dashboard-primary">${['Total Pelanggan','Pelanggan Aktif','Tagihan Belum Dibayar','Pendapatan','Registrasi Menunggu'].map(stat).join('')}</div>
  <div class="lt-dashboard-grid lt-dashboard-mini">${Array.from({length:6},()=>'<div class="lt-ao-mini"><span>•</span><div>Sesi hotspot aktif<br>Rp 999999999999999999</div></div>').join('')}</div>
  <div class="lt-dashboard-grid lt-dashboard-network lt-dashboard-pair">${section('Ringkasan Jaringan','Sesi PPPoE<br>Sesi Hotspot')}${bandwidthCard}</div>
  <div class="lt-dashboard-grid lt-dashboard-finance">${section('Tren Keuangan','<div style="height:216px">Chart region test</div>')}${section('Status Pelanggan','Belum ada data')}</div>
  <div class="lt-dashboard-grid lt-dashboard-activities">${section('Aktivitas Pembayaran','<div class="lt-ao-empty">Belum ada pembayaran tercatat</div>')}${section('Perlu Tindakan','Tidak ada tagihan mendekati jatuh tempo')}${section('Penjualan Voucher Agen','<div style="height:180px">Agen</div>')}${section('Pelanggan Baru','<ul class="lt-dashboard-customer-list"><li><dl class="lt-dashboard-customer-details"><dt>Username</dt><dd>usernamepanjangtanpaspasi123456789</dd><dt>Paket</dt><dd>Profil dengan nama yang panjang</dd></dl></li></ul>')}</div>
  <div class="lt-dashboard-grid lt-dashboard-actions">${Array.from({length:8},()=>'<div class="lt-ao-action">Pembayaran Manual</div>').join('')}</div>
  </main></div>`;
  const document = `<!doctype html><meta charset="utf-8"><style>${basic}\n${css}</style>${cases.flatMap(([v,w])=>['light','dark'].map(theme=>dashboard(v,w,theme))).join('')}<pre id="result"></pre><script>
   const errors=[];
   const close=(a,b)=>Math.abs(a-b)<1.2;
   for(const main of document.querySelectorAll('main')){
     const width=Number(main.dataset.width);
     const expect={primary:width>=1000?5:width>=660?3:width>=360?2:1,mini:width>=1000?6:width>=660?3:width>=360?2:1,network:width>=900?2:1,finance:width>=900?2:1,activities:width>=1080?4:width>=660?2:1,actions:width>=1080?8:width>=660?4:width>=360?2:1};
     const card=main.querySelector('.lt-dashboard-bandwidth');
     const title=card.querySelector('header > div:first-child').getBoundingClientRect();
     const controls=card.querySelector('.lt-bandwidth-controls').getBoundingClientRect();
     const plot=card.querySelector('.lt-bandwidth-plot').getBoundingClientRect();
     const wide=card.clientWidth>=600;
     if(wide&&!(controls.left>=title.right-1&&close((controls.top+controls.bottom)/2,(title.top+title.bottom)/2)))errors.push('bandwidth header alignment '+width);
     if(!wide&&controls.top<title.bottom-1)errors.push('bandwidth header wrap '+width);
     if(!close(plot.height,wide?116:142))errors.push('bandwidth compact plot height '+width);
     for(const select of card.querySelectorAll('select'))if(select.getBoundingClientRect().width<30)errors.push('bandwidth selector too narrow '+width);
     if(main.scrollWidth>main.clientWidth+1)errors.push('main overflow '+width);
     for(const [name,count] of Object.entries(expect)){
       const grid=main.querySelector('.lt-dashboard-'+name),cards=[...grid.children];
       const rects=cards.map(c=>c.getBoundingClientRect());
       const first=rects.filter(r=>close(r.top,rects[0].top));
       if(first.length!==Math.min(count,cards.length)) errors.push(name+' column count '+width+' got '+first.length);
       if(first.some(r=>!close(r.height,first[0].height)))errors.push(name+' height alignment '+width);
       if(!['network','finance'].includes(name)&&first.some(r=>!close(r.width,first[0].width)))errors.push(name+' width alignment '+width);
       if(count===2&&name==='network'&&!close(first[1].width,2*first[0].width))errors.push('network ratio '+width);
       if(count===2&&name==='finance'&&!close(first[0].width,2*first[1].width))errors.push('finance ratio '+width);
       if(cards.some(c=>c.scrollWidth>c.clientWidth+1))errors.push(name+' card overflow '+width);
     }
   }
   document.getElementById('result').textContent=JSON.stringify(errors);
   </script>`;
  try {
    const input = join(dir, 'layout.html');
    writeFileSync(input, document);
    const output = execFileSync(process.env.CHROME_BIN || 'google-chrome', [
      '--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage',
      '--window-size=2100,900','--user-data-dir='+join(dir,'chrome'),'--dump-dom',
      pathToFileURL(input).href,
    ], { encoding:'utf8', stdio:['ignore','pipe','ignore'], timeout:60000, maxBuffer:8*1024*1024 });
    const result = output.match(/<pre id="result">([^<]*)<\/pre>/);
    assert.ok(result, 'missing browser geometry results');
    assert.deepEqual(JSON.parse(result[1]), []);
  } finally { rmSync(dir, { recursive:true,force:true }); }
});
