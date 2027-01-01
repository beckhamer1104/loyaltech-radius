// Independent LoyalTech layout. Mikhmon-style flow uses verified physical-margin
// and natural wrap principles, without copying its GPL implementation/templates.
const MM_PER_PX=25.4/96;
export const PAGE_GUARD_MM=0.8;
export const PAPER_SIZES=Object.freeze({A4:[210,297],F4:[210,330],Legal:[215.9,355.6]});
export const ORIGINAL_CARD_MM=Object.freeze({width:190*MM_PER_PX,height:98*MM_PER_PX});
export const DEFAULT_PRINT_OPTIONS=Object.freeze({
 paper:'F4',orientation:'landscape',customWidth:210,customHeight:330,
 mode:'fit',rows:4,columns:5,marginTop:5,marginBottom:5,marginLeft:5,marginRight:5,
 gapX:2,gapY:2,autoFit:true,centerX:true,centerY:true,cutLines:false,border:true,background:true
});
export const MIKHMON_FLOW_PRESET=Object.freeze({mode:'flow',marginTop:9,marginBottom:3,marginLeft:7,marginRight:3,gapX:4*MM_PER_PX,gapY:4*MM_PER_PX});
const choices=(x,valid,label)=>{if(!valid.includes(x))throw new Error(label+' tidak valid');return x;};
const number=(x,min,max,label,integer=false)=>{
 if(typeof x!=='number'||!Number.isFinite(x)||x<min||x>max||(integer&&!Number.isInteger(x)))throw new Error(label+' harus '+min+'–'+max+(integer?' (bilangan bulat)':' mm'));
 return x;
};
export function normalizePrintOptions(value){
 const v=typeof value==='string'?{paper:value}:value||{};
 const src={...DEFAULT_PRINT_OPTIONS,...v};
 const result={paper:choices(src.paper,['A4','F4','Legal','Custom'],'Kertas'),
 orientation:choices(src.orientation,['landscape','portrait'],'Orientasi'),
 customWidth:number(src.customWidth,100,500,'Lebar kertas'),customHeight:number(src.customHeight,100,500,'Tinggi kertas'),
 mode:choices(src.mode,['original','fit','flow'],'Mode cetak'),rows:number(src.rows,1,12,'Baris',true),columns:number(src.columns,1,10,'Kolom',true)};
 for(const k of ['marginTop','marginBottom','marginLeft','marginRight'])result[k]=number(src[k],0,50,k);
 for(const k of ['gapX','gapY'])result[k]=number(src[k],0,20,k);
 for(const k of ['autoFit','centerX','centerY','cutLines','border','background']){
  if(typeof src[k]!=='boolean')throw new Error('Opsi '+k+' tidak valid');result[k]=src[k];
 }
 return result;
}
export function calculatePrintLayout(value){
 const options=normalizePrintOptions(value);
 const {paper,orientation,customWidth,customHeight,mode,autoFit,marginLeft,marginRight,marginTop,marginBottom,gapX,gapY}=options;
 const pair=paper==='Custom'?[customWidth,customHeight]:PAPER_SIZES[paper];
 const pageWidth=orientation==='landscape'?Math.max(...pair):Math.min(...pair);
 const pageHeight=orientation==='landscape'?Math.min(...pair):Math.max(...pair);
 const printableWidth=pageWidth-marginLeft-marginRight,printableHeight=pageHeight-marginTop-marginBottom;
 if(printableWidth<=0||printableHeight<=0)throw new Error('Margin menghabiskan area cetak.');
 let {rows,columns}=options;
 if(mode==='flow'){
  columns=Math.floor((printableWidth+gapX-PAGE_GUARD_MM)/(ORIGINAL_CARD_MM.width+gapX+1e-6));
  rows=Math.floor((printableHeight+gapY-PAGE_GUARD_MM)/(ORIGINAL_CARD_MM.height+gapY+1e-6));
  if(rows<1||columns<1)throw new Error('Area cetak terlalu kecil untuk kartu MKS asli.');
 }
 // Leave sub-millimetre tolerance for Chromium CSS/page rounding.
 const cellW=(printableWidth-gapX*(columns-1)-PAGE_GUARD_MM)/columns;
 const cellH=(printableHeight-gapY*(rows-1)-PAGE_GUARD_MM)/rows;
 if(cellW<=0||cellH<=0)throw new Error('Baris/kolom dan jarak melebihi area cetak.');
 const portraitCard=mode==='fit'&&autoFit&&cellW/cellH<.95;
 let baseWidth=portraitCard?145:190,baseHeight=portraitCard?174:98;
 let scale=Math.min(cellW/(baseWidth*MM_PER_PX),cellH/(baseHeight*MM_PER_PX));
 if(mode==='flow'||!autoFit){
  if(scale<1-1e-6)throw new Error('Ukuran asli tidak muat. Kurangi baris/kolom atau aktifkan Auto fit.');
  scale=1;
 }
 if(scale<.62)throw new Error('Voucher terlalu kecil untuk kode dan QR yang terbaca. Kurangi jumlah baris/kolom.');
 let width=baseWidth*MM_PER_PX*scale,height=baseHeight*MM_PER_PX*scale;
 if(mode==='fit'&&autoFit){
  width=cellW;height=cellH;baseWidth=width/(MM_PER_PX*scale);baseHeight=height/(MM_PER_PX*scale);
 }
 const gridWidth=width*columns+gapX*(columns-1),gridHeight=height*rows+gapY*(rows-1);
 return {options,pageWidth,pageHeight,printableWidth,printableHeight,columns,rows,perPage:columns*rows,width,height,scale,
 baseWidth,baseHeight,portraitCard,gridWidth,gridHeight,
 offsetX:options.centerX?(printableWidth-gridWidth)/2:0,offsetY:options.centerY?(printableHeight-gridHeight)/2:0};
}
const key=(role,userId)=>'lt-mks-print-v46-'+role+'-'+encodeURIComponent(userId||'local');
export function readPrintPreference(role,userId){
 try{
  const stored=localStorage.getItem(key(role,userId));
  if(stored){const option=normalizePrintOptions(JSON.parse(stored));calculatePrintLayout(option);return option;}
  const paper=localStorage.getItem('lt-mks-paper-'+role);
  return {...DEFAULT_PRINT_OPTIONS,...(paper==='A4'?{paper}:{})};
 }catch{return {...DEFAULT_PRINT_OPTIONS};}
}
export function savePrintPreference(role,userId,value){
 const {options}=calculatePrintLayout(value);
 try{localStorage.setItem(key(role,userId),JSON.stringify(options));}catch{}
}
