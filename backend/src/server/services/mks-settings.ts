import 'server-only';
import { mkdir, readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const root = '/var/data/salfanet/mks-v45';
const defaults = { wifiName: 'LOYAL TECH WiFi', slogan: 'Internet Cepat, Harga Hemat', csPhone: '', loginURL: 'http://loyaltech.gtlo/login' };
type Branding = typeof defaults;
type Colors = Record<string, string>;
export type MksSettings = Branding & { agentColors: Colors; priceColors: Colors };
type Section = 'branding' | 'agentColors' | 'priceColors';
const fields = ['wifiName','slogan','csPhone','loginURL'] as const;
function validateBrand(value: unknown): Branding {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Pengaturan tidak valid');
  const v = value as Record<string, unknown>;
  const out = { ...defaults };
  const max = {wifiName: 20, slogan: 40, csPhone: 20, loginURL: 200};
  for (const k of fields) {
    if (typeof v[k] !== 'string' || v[k].length > max[k] || /[\x00-\x1f\x7f]/.test(v[k])) throw new Error('Nilai '+k+' tidak valid');
    out[k] = v[k].trim();
  }
  const url = new URL(out.loginURL);
  if (!out.wifiName || !['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash || url.host.length > 40) throw new Error('Nama WiFi atau alamat login tidak valid');
  out.loginURL = url.toString();
  return out;
}
function validateColors(value: unknown, section: Section): Colors {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Warna tidak valid');
  const entries = Object.entries(value);
  if (entries.length > 10000) throw new Error('Terlalu banyak warna');
  const result: Colors = Object.create(null);
  for (const [id, color] of entries) {
    if (!(section==='priceColors'? /^\d{1,10}$/: /^[a-zA-Z0-9_-]{1,100}$/).test(id) || ['__proto__','constructor','prototype'].includes(id) || typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) throw new Error('Warna tidak valid');
    result[id] = color.toLowerCase();
  }
  return result;
}
async function readSection<T>(section: Section, fallback: T): Promise<T> {
  try { return JSON.parse(await readFile(join(root,section+'.json'),'utf8')) as T; }
  catch(e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return fallback; throw e; }
}
export async function readMksSettings(): Promise<MksSettings> {
  const [branding,agentColors,priceColors] = await Promise.all([readSection('branding',defaults),readSection('agentColors',{}),readSection('priceColors',{})]);
  return {...validateBrand(branding),agentColors:validateColors(agentColors,'agentColors'),priceColors:validateColors(priceColors,'priceColors')};
}
// Serialize read/modify/write of the existing agent map across PM2 workers.
async function withAgentColorLock<T>(fn:()=>Promise<T>):Promise<T> {
  await mkdir(root,{recursive:true,mode:0o700});
  const lock=join(root,'agent-colors.lock');
  const { open }=await import('node:fs/promises');
  let file:Awaited<ReturnType<typeof open>>|undefined;
  for(let attempt=0;attempt<100;attempt++){
    try {file=await open(lock,'wx',0o600);break;}
    catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;await new Promise(resolve=>setTimeout(resolve,50));}
  }
  if(!file)throw new Error('Pengaturan warna sedang dipakai; coba lagi');
  try{return await fn();}finally{try{await file.close();}finally{await unlink(lock);}}
}
async function writeSection(section:Section,data:unknown){
  await mkdir(root,{recursive:true,mode:0o700});
  const tmp=join(root,randomUUID()+'.tmp');
  try {
    await writeFile(tmp,JSON.stringify(data)+'\n',{mode:0o600,flag:'wx'});
    await rename(tmp,join(root,section+'.json'));
  } finally { await unlink(tmp).catch(()=>{}); }
}
export async function saveAgentColor(id:string,color:unknown){
  if(!/^[a-zA-Z0-9_-]{1,100}$/.test(id)||['__proto__','constructor','prototype'].includes(id))throw new Error('ID agen tidak valid');
  if(color!==null)validateColors({[id]:color},'agentColors');
  await withAgentColorLock(async()=>{
    const colors=validateColors(await readSection('agentColors',{}),'agentColors');
    if(color===null)delete colors[id];else colors[id]=(color as string).toLowerCase();
    await writeSection('agentColors',colors);
  });
}
export async function saveMksSection(section: unknown,value: unknown) {
  if (section!=='branding' && section!=='agentColors' && section!=='priceColors') throw new Error('Bagian tidak dikenal');
  const data = section==='branding'?validateBrand(value):validateColors(value,section);
  if(section==='agentColors')await withAgentColorLock(()=>writeSection(section,data));
  else await writeSection(section,data);
}
