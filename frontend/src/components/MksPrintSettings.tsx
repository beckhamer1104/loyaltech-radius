'use client';
import { DEFAULT_PRINT_OPTIONS, MIKHMON_FLOW_PRESET, calculatePrintLayout, type MksPrintOptions } from '@/lib/utils/mksPrintLayout.mjs';

type Props={value:MksPrintOptions;onChange:(value:MksPrintOptions)=>void;count:number};
const inputClass='mt-1 block w-full min-w-0 rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground';
const numericFields=[
 ['rows','Baris',1,12],['columns','Kolom',1,10],
 ['marginTop','Atas (mm)',0,50],['marginBottom','Bawah (mm)',0,50],
 ['marginLeft','Kiri (mm)',0,50],['marginRight','Kanan (mm)',0,50],
 ['gapX','Jarak horizontal (mm)',0,20],['gapY','Jarak vertikal (mm)',0,20],
] as const;
const toggles=[
 ['autoFit','Auto fit'],['centerX','Tengah horizontal'],['centerY','Tengah vertikal'],
 ['cutLines','Garis potong'],['border','Border voucher'],['background','Cetak background'],
] as const;
export default function MksPrintSettings({value,onChange,count}:Props){
 let warning='',layout:ReturnType<typeof calculatePrintLayout>|undefined;
 try{layout=calculatePrintLayout(value);}catch(e){warning=e instanceof Error?e.message:'Pengaturan tidak valid.';}
 const set=<K extends keyof MksPrintOptions>(key:K,v:MksPrintOptions[K])=>onChange({...value,[key]:v});
 const pct=(n:number,d:number)=>100*n/d+'%';
 const format=(n:number)=>n.toFixed(1);
 return <div className="space-y-3 text-xs">
   <div className="grid grid-cols-2 gap-2">
     <label>Ukuran kertas<select className={inputClass} value={value.paper} onChange={e=>set('paper',e.target.value as MksPrintOptions['paper'])}>
       <option value="F4">F4 (210 × 330 mm)</option><option value="A4">A4 (210 × 297 mm)</option><option value="Legal">Legal (215,9 × 355,6)</option><option value="Custom">Custom</option>
     </select></label>
     <label>Orientasi<select className={inputClass} value={value.orientation} onChange={e=>set('orientation',e.target.value as MksPrintOptions['orientation'])}><option value="landscape">Landscape</option><option value="portrait">Portrait</option></select></label>
     {value.paper==='Custom'&&(['customWidth','customHeight'] as const).map((key,i)=><label key={key}>{i?'Tinggi':'Lebar'} (mm)<input className={inputClass} value={value[key]} type="number" min={100} max={500} step={.1} onChange={e=>set(key,Number(e.target.value))}/></label>)}
   </div>
   <label className="block">Mode cetak<select className={inputClass} value={value.mode} onChange={e=>{
     const mode=e.target.value as MksPrintOptions['mode'];
     onChange(mode==='flow'?{...value,...MIKHMON_FLOW_PRESET}:value.mode==='flow'?{...value,marginTop:5,marginBottom:5,marginLeft:5,marginRight:5,gapX:2,gapY:2,mode}:{...value,mode});
   }}><option value="fit">Fit to Page — isi area cetak</option><option value="original">Original MKS — rasio asli</option><option value="flow">Mikhmon V3 Style — alur otomatis</option></select></label>
   <p className="text-muted-foreground">
     {value.mode==='fit'?'Ukuran kartu beradaptasi; logo dan QR tidak ditarik. Matikan Auto fit untuk memakai ukuran asli.':value.mode==='original'?'Rasio kartu tetap 190:98. Ruang ekstra tidak diisi dengan peregangan.':'Ukuran kartu LoyalTech tetap; jumlah per lembar dihitung dari area cetak dan jarak antar-kartu.'}
   </p>
   <details className="rounded-lg border border-border p-2" open>
     <summary className="cursor-pointer font-semibold">Margin dan tata letak</summary>
     <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
       {numericFields.map(([key,label,min,max])=><label className="min-w-0" key={key}>{label}<input className={inputClass} type="number" min={min} max={max} step={key==='rows'||key==='columns'?1:.1} disabled={value.mode==='flow'&&(key==='rows'||key==='columns')} value={value.mode==='flow'&&layout&&(key==='rows'||key==='columns')?layout[key]:value[key]} onChange={e=>set(key,Number(e.target.value))}/></label>)}
     </div>
     <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
       {toggles.map(([key,label])=><label className="flex items-center gap-2" key={key}><input type="checkbox" checked={value[key]} disabled={value.mode==='flow'&&key==='autoFit'} onChange={e=>set(key,e.target.checked)}/>{label}</label>)}
     </div>
     <button type="button" className="mt-3 underline text-primary" onClick={()=>onChange({...DEFAULT_PRINT_OPTIONS})}>Reset pengaturan</button>
   </details>
   {warning&&<p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 p-2 text-destructive">{warning}</p>}
   {layout&&<>
     <div className="flex flex-wrap items-baseline justify-between gap-2">
       <span className="font-semibold">Preview tata letak · {layout.rows} × {layout.columns} = {layout.perPage} voucher/lembar</span>
       <span className="text-muted-foreground">{Math.ceil(count/layout.perPage)} lembar · {format(layout.width)} × {format(layout.height)} mm/kartu</span>
     </div>
     <div className="mx-auto relative bg-white border border-border max-w-full" style={{width:layout.pageWidth>=layout.pageHeight?'100%':'60%',aspectRatio:layout.pageWidth+'/'+layout.pageHeight}} aria-label="Preview posisi voucher pada lembar pertama">
       <div className="absolute grid content-start" style={{
         left:pct(value.marginLeft+layout.offsetX,layout.pageWidth),top:pct(value.marginTop+layout.offsetY,layout.pageHeight),
         width:pct(layout.gridWidth,layout.pageWidth),height:pct(layout.gridHeight,layout.pageHeight),
         gridTemplateColumns:'repeat('+layout.columns+', minmax(0,1fr))',
         gridTemplateRows:'repeat('+layout.rows+', minmax(0,1fr))',
         columnGap:pct(value.gapX,layout.gridWidth),rowGap:pct(value.gapY,layout.gridHeight)
       }}>
         {Array.from({length:layout.perPage},(_,i)=><div key={i} className={i<count?'relative overflow-hidden bg-slate-100 border border-slate-400':'border border-dashed border-slate-200'}>
           {i<count&&<div className="absolute inset-0" style={{background:value.background?'linear-gradient(112deg,#fff 60%,#e2e8f0 60%)':'#fff'}}>
             <div className="absolute left-[8%] top-[13%] w-[45%] h-[8%] bg-slate-400"/>
             <div className="absolute left-[8%] top-[40%] w-[45%] h-[5%] bg-slate-500"/>
             <div className="absolute right-[8%] top-[33%] w-[25%] aspect-square border border-slate-400"/>
             <div className="absolute bottom-0 w-full h-[10%] bg-slate-500"/>
           </div>}
         </div>)}
       </div>
     </div>
   </>}
   <p className="text-muted-foreground">Gunakan kertas dan orientasi yang sama di driver, skala 100%, matikan header/footer browser. Untuk PDF pilih “Save as PDF” pada dialog cetak. Preview penuh menggunakan voucher sebenarnya.</p>
 </div>;
}
