'use client';
import { useEffect, useState } from 'react';
import { apiAdmin } from '@/lib/api';
import { Button } from '@/components/ui/button';
import type { MksPreferences } from '@/lib/utils/mksNative.mjs';

type Section='branding'|'agentColors'|'priceColors';
type Response={settings:MksPreferences;agents:{id:string;name:string}[];profiles:{id:string;name:string;sellingPrice:number}[]};
const fields=[['wifiName','Nama WiFi',20],['slogan','Slogan',40],['csPhone','Nomor CS (kosong = nomor perusahaan)',20],['loginURL','URL login hotspot',200]] as const;
export function MksVoucherSettings({section='branding'}:{section?:Section}) {
 const [data,setData]=useState<Response|null>(null);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [failed,setFailed]=useState(false);
 const load=()=>{setMessage('');setData(null);apiAdmin<Response>('/api/admin/mks-settings?edit=1',{cache:'no-store'}).then(setData).catch(()=>{setFailed(true);setMessage('Pengaturan MKS tidak dapat dimuat.');});};
 useEffect(load,[]);
 const settings=data?.settings;
 const update=(key:string,value:string)=>{if(!data)return;setData({...data,settings:{...data.settings,[key]:value}});};
 const changeColor=(id:string,value:string|null)=>{if(!data||section==='branding')return;const colors={...data.settings[section]};if(value===null)delete colors[id];else colors[id]=value;setData({...data,settings:{...data.settings,[section]:colors}});};
 const save=async()=>{if(!settings)return;setBusy(true);setMessage('');try{
   const value=section==='branding'?Object.fromEntries(fields.map(([key])=>[key,settings[key]??''])):settings[section]??{};
   const result=await apiAdmin<{settings:MksPreferences}>('/api/admin/mks-settings',{method:'PUT',body:JSON.stringify({section,value})});
   setData(prev=>prev?{...prev,settings:result.settings}:prev);setFailed(false);setMessage('Pengaturan voucher tersimpan.');
 }catch(e){setFailed(true);setMessage(e instanceof Error?e.message:'Gagal menyimpan pengaturan.');}finally{setBusy(false);}};
 const entries=section==='agentColors'?(data?.agents??[]).map(a=>({id:a.id,name:a.name})):Array.from(new Map((data?.profiles??[]).map(p=>[String(p.sellingPrice),{id:String(p.sellingPrice),name:'Rp '+p.sellingPrice.toLocaleString('id-ID')}])).values());
 return <section className="ao-card p-3 space-y-3">
   <h2 className="text-sm font-semibold text-foreground">MKS V4.5 — {section==='branding'?'Identitas voucher':section==='agentColors'?'Warna diagonal agen':'Warna harga dan footer'}</h2>
   {!settings?<div className="text-xs text-muted-foreground">{message||'Memuat pengaturan…'} {failed&&<Button type="button" variant="outline" size="sm" onClick={load}>Coba lagi</Button>}</div>:<>
   {section==='branding'?<div className="grid gap-3 sm:grid-cols-2">{fields.map(([key,label,maxLength])=><label key={key} className="text-xs space-y-1 block">{label}<input className="block w-full rounded-md border border-border bg-background p-2 text-sm" value={settings[key]??''} maxLength={maxLength} disabled={busy} onChange={e=>update(key,e.target.value)}/></label>)}</div>:
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{entries.map(({id,name})=><div key={id} className="flex items-center gap-2 rounded-md border border-border p-2"><span className="flex-1 text-xs">{name}</span><input type="color" aria-label={'Warna '+name} value={settings[section]?.[id]??(section==='priceColors'?'#b91c1c':'#475569')} disabled={busy} onChange={e=>changeColor(id,e.target.value)}/><Button type="button" size="sm" variant="outline" disabled={busy||!settings[section]?.[id]} onClick={()=>changeColor(id,null)}>Otomatis</Button></div>)}</div>}
   <Button type="button" size="sm" disabled={busy} onClick={save}>{busy?'Menyimpan…':'Simpan pengaturan MKS'}</Button>
   {message&&<p role="status" className={failed?'text-xs text-red-500':'text-xs text-green-600'}>{message}</p>}
   </>}
 </section>;
}
