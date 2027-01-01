/** Offline Ed25519 license protocol. No key generation or private keys in customer code. */
import { createHash, createPublicKey, randomUUID, verify } from 'node:crypto';
import {
  closeSync, constants, existsSync, fsyncSync, fstatSync, linkSync, lstatSync,
  mkdirSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, unlinkSync, writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { isIP } from 'node:net';

export const PRODUCT = 'loyaltech-radius';
export const MAX_TOKEN_LENGTH = 8192;
const TOLERANCE = 5 * 60 * 1000;
const ID = /^[0-9A-F]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const KEY_ID = /^[0-9a-f]{32}$/;
const REQUIRED_KEYS = ['version','product','licenseId','keyId','serverMachineId','type','customerId','issuedAt','expiresAt','routerDeviceId'];
const fail = (code, message) => { throw new LicenseError(code, message); };

export class LicenseError extends Error {
  constructor(code, message) { super(message); this.name = 'LicenseError'; this.code = code; }
}
const hash = value => createHash('sha256').update(value, 'utf8').digest('hex').toUpperCase();
export function makeServerMachineId(machineId, installationId) {
  const machine = String(machineId).trim().toLowerCase();
  const install = String(installationId).trim().toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(machine) || /^0+$/.test(machine) || !UUID.test(install))
    fail('MACHINE_ID_UNAVAILABLE', 'Identitas sistem atau instalasi tidak valid.');
  return hash('LT-server-v1\0' + machine + '\0' + install);
}
// RouterOS CHR can report a hypervisor-specific board name (e.g. CHR QEMU ...).
// Match the complete leading CHR token; never use the board name as the device ID.
export function isChrBoardName(boardName) {
  return typeof boardName === 'string' && /^CHR(?:\s|$)/i.test(boardName.trim());
}
// Input for the Super Admin identity-only pre-registration flow. No DNS resolution,
// loopback, link-local/metadata targets, command input or ambiguous request mode.
export function parseNewRouterIdentityRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).length !== 5 ||
      !['mode','ipAddress','username','password','port'].every(key=>Object.hasOwn(body,key)) ||
      body.mode !== 'new' || typeof body.ipAddress !== 'string' ||
      isIP(body.ipAddress) !== 4 ||
      typeof body.username !== 'string' || !body.username.trim() || body.username.length > 128 ||
      typeof body.password !== 'string' || !body.password || body.password.length > 512 ||
      /[\x00-\x1f\x7f]/.test(body.username) || /[\x00-\x1f\x7f]/.test(body.password) ||
      !Number.isInteger(body.port) || body.port < 1 || body.port > 65535)
    fail('FORMAT','Data koneksi MikroTik tidak valid.');
  const [a,b] = body.ipAddress.split('.').map(Number);
  if (a === 0 || a === 127 || a >= 224 || (a === 169 && b === 254))
    fail('FORMAT','Alamat IPv4 MikroTik tidak diizinkan.');
  return {ipAddress:body.ipAddress, username:body.username, password:body.password, port:body.port};
}
export function makeRouterDeviceId(kind, rawIdentifier) {
  if (kind !== 'routerboard' && kind !== 'chr') fail('DEVICE_ID_UNAVAILABLE', 'Tipe perangkat tidak didukung.');
  const id = String(rawIdentifier ?? '').trim().toUpperCase();
  if (id.length < 4 || id.length > 128 || !/^[A-Z0-9-]+$/.test(id) ||
      /^(?:0+|-+|UNKNOWN|NONE|DEFAULT|N\/A|NO-SERIAL|UNLICENSED)$/.test(id))
    fail('DEVICE_ID_UNAVAILABLE', 'Identitas MikroTik tidak dapat diverifikasi.');
  return hash('LT-router-v1\0' + kind + '\0' + id);
}
export function keyIdForKey(key) {
  const publicKey = createPublicKey(key);
  if (publicKey.asymmetricKeyType !== 'ed25519') fail('KEY_CONFIG', 'Public key bukan Ed25519.');
  return createHash('sha256').update(publicKey.export({ type:'spki', format:'der' })).digest('hex').slice(0,32);
}
function decodePart(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) fail('FORMAT', 'Format lisensi tidak valid.');
  const bytes = Buffer.from(value,'base64url');
  if (bytes.toString('base64url') !== value) fail('FORMAT', 'Encoding lisensi tidak canonical.');
  return bytes;
}
function isoMillis(value) {
  if (typeof value !== 'string') return NaN;
  const t = Date.parse(value);
  return Number.isFinite(t) && new Date(t).toISOString() === value ? t : NaN;
}
export function verifyLicense(token, publicKeys, machineId, options = {}) {
  const now = options.now ?? Date.now();
  if (typeof token !== 'string' || token.length > MAX_TOKEN_LENGTH || token.includes('\n')) fail('FORMAT', 'Format lisensi tidak valid.');
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'LT1') fail('FORMAT', 'Format lisensi tidak valid.');
  let data;
  try { data = JSON.parse(decodePart(parts[1]).toString('utf8')); }
  catch { fail('FORMAT', 'Payload lisensi tidak valid.'); }
  if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length !== REQUIRED_KEYS.length ||
      REQUIRED_KEYS.some(k => !Object.hasOwn(data,k)) || data.version !== 1 || data.product !== PRODUCT ||
      typeof data.licenseId !== 'string' || !UUID.test(data.licenseId) || typeof data.keyId !== 'string' || !KEY_ID.test(data.keyId) ||
      typeof data.serverMachineId !== 'string' || !ID.test(data.serverMachineId) ||
      !['router','onboarding','owner'].includes(data.type) || typeof data.customerId !== 'string' ||
      !data.customerId.trim() || data.customerId.length > 128 || /[\x00-\x1f\x7f]/.test(data.customerId) ||
      (data.type === 'router' ? typeof data.routerDeviceId !== 'string' || !ID.test(data.routerDeviceId) : data.routerDeviceId !== null))
    fail('FORMAT', 'Isi lisensi tidak sesuai produk atau versi.');
  const signed = Buffer.from(parts[0]+'.'+parts[1], 'ascii');
  const signature = decodePart(parts[2]);
  if (!Object.hasOwn(publicKeys,data.keyId) || typeof publicKeys[data.keyId] !== 'string') fail('UNKNOWN_KEY', 'Kunci publik lisensi belum dipercaya.');
  const key = createPublicKey(publicKeys[data.keyId]);
  if (key.asymmetricKeyType !== 'ed25519' || keyIdForKey(publicKeys[data.keyId]) !== data.keyId ||
      signature.length !== 64 || !verify(null,signed,key,signature)) fail('INVALID_SIGNATURE','Tanda tangan lisensi tidak valid.');
  if (data.serverMachineId !== machineId) fail('MACHINE_MISMATCH', 'Lisensi bukan untuk instalasi ini.');
  const issuedAt = isoMillis(data.issuedAt);
  const expiresAt = data.expiresAt === null ? null : isoMillis(data.expiresAt);
  if ((data.type === 'owner' && data.expiresAt !== null) || !Number.isFinite(issuedAt) || (expiresAt !== null && (!Number.isFinite(expiresAt) || expiresAt <= issuedAt)))
    fail('FORMAT','Masa berlaku lisensi tidak valid.');
  if (issuedAt > now + TOLERANCE) fail('NOT_YET_VALID','Jam sistem atau tanggal penerbitan lisensi tidak sesuai.');
  if (expiresAt !== null && now >= expiresAt && !options.allowExpired) fail('EXPIRED','Lisensi telah kedaluwarsa.');
  if (options.routerId && data.type !== 'owner' && (data.type !== 'router' || data.routerDeviceId !== options.routerId))
    fail('DEVICE_MISMATCH','Lisensi bukan untuk perangkat MikroTik ini.');
  return data;
}
function privateDirectory(dir) {
  mkdirSync(dir,{recursive:true, mode:0o700});
  const st = lstatSync(dir);
  if (!st.isDirectory() || st.isSymbolicLink() || realpathSync(dir)!==dir || (st.mode & 0o077)!==0)
    fail('STORAGE','Direktori lisensi harus berupa direktori privat, bukan symlink (0700).');
}
function readPrivate(file, limit=MAX_TOKEN_LENGTH) {
  let fd;
  try {
    fd=openSync(file, constants.O_RDONLY|constants.O_NOFOLLOW);
    const st=fstatSync(fd);
    if (!st.isFile() || st.nlink!==1 || (st.mode & 0o077)!==0 || st.size > limit) fail('STORAGE','File lisensi tidak aman.');
    return readFileSync(fd,'utf8');
  } finally { if (fd!==undefined) closeSync(fd); }
}
function syncDirectory(dir) {
  const fd=openSync(dir,constants.O_RDONLY|constants.O_DIRECTORY);
  try { fsyncSync(fd); } finally { closeSync(fd); }
}
function atomicWrite(file, value, exclusive=false) {
  const dir=path.dirname(file), tmp=path.join(dir,'.temp-'+randomUUID());
  let fd;
  try {
    fd=openSync(tmp,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
    writeFileSync(fd,value); fsyncSync(fd); closeSync(fd); fd=undefined;
    if(exclusive) { linkSync(tmp,file); unlinkSync(tmp); }
    else renameSync(tmp,file);
    syncDirectory(dir);
  } finally {
    if(fd!==undefined) closeSync(fd);
    try { unlinkSync(tmp); } catch (e) { if(e.code!=='ENOENT') throw e; }
  }
}
function readOrNull(file,limit) { try { return readPrivate(file,limit); } catch(e){ if(e.code==='ENOENT') return null; throw e; } }
function installationId(dir) {
  const file=path.join(dir,'installation-id');
  const stored=readOrNull(file,64);
  if(stored !== null) return stored.trim();
  try { atomicWrite(file,randomUUID()+'\n',true); } catch(e) { if(e.code!=='EEXIST') throw e; }
  return readPrivate(file,64).trim();
}
function slotFile(p) { return p.type==='router' ? 'router-'+p.routerDeviceId+'.lt' : p.type+'.lt'; }
function metadata(p,now) {
  const expiry=p.expiresAt===null?null:Date.parse(p.expiresAt);
  const status=expiry===null?'Permanent': expiry<=now?'Expired':expiry-now<=30*86400000?'Expiring soon':'Active';
  return { licenseId:p.licenseId, type:p.type, routerDeviceId:p.routerDeviceId, issuedAt:p.issuedAt, expiresAt:p.expiresAt, status };
}
export class LicenseStore {
  constructor({dir, publicKeys, machineIdSource=()=>readFileSync('/etc/machine-id','utf8'), now=()=>Date.now()}) {
    this.dir=path.resolve(dir); this.publicKeys=publicKeys; this.machineIdSource=machineIdSource; this.now=now;
  }
  get machineId() {
    privateDirectory(this.dir);
    return makeServerMachineId(this.machineIdSource(),installationId(this.dir));
  }
  checkClock() {
    privateDirectory(this.dir);
    const now=this.now(), file=path.join(this.dir,'clock-highwater');
    if(!Number.isSafeInteger(now)||now<0) fail('CLOCK','Jam sistem tidak valid.');
    const raw=readOrNull(file,40);
    const previous=raw===null?0:Number(raw);
    if(!Number.isSafeInteger(previous)||previous<0) fail('CLOCK','Metadata jam lisensi rusak.');
    if(previous>now+TOLERANCE) fail('CLOCK_ROLLBACK','Jam sistem mundur; hubungi administrator.');
    if(now>previous+60000) atomicWrite(file,String(now));
    return now;
  }
  configured() {
    const entries=Object.entries(this.publicKeys);
    if(entries.length===0) return false;
    return entries.every(([id,pem])=>{try{return id===keyIdForKey(pem)}catch{return false}});
  }
  readSlot(filename, options={}) {
    const token=readOrNull(path.join(this.dir,filename));
    if(token===null) return null;
    const p=verifyLicense(token,this.publicKeys,this.machineId,{now:this.checkClock(), ...options});
    if(slotFile(p)!==filename) fail('DEVICE_MISMATCH','Slot lisensi tidak cocok.');
    return p;
  }
  list() {
    const machineId=this.machineId, now=this.checkClock();
    const files=readdirSync(this.dir).filter(n=>/^(?:owner|onboarding|router-[0-9A-F]{64})\.lt$/.test(n));
    if(files.length>4096) fail('STORAGE','Terlalu banyak file lisensi.');
    const licenses=files.sort().map(name=>{
      let routerDeviceId=name.startsWith('router-')?name.slice(7,-3):null;
      try {
        const p=this.readSlot(name,{allowExpired:true});
        return metadata(p,now);
      } catch(e) {
        return {type:routerDeviceId?'router':name.slice(0,-3), routerDeviceId, status: e.code==='INVALID_SIGNATURE'?'Invalid signature': ['MACHINE_MISMATCH','DEVICE_MISMATCH'].includes(e.code)?'Device mismatch':'Invalid', licenseId:null, issuedAt:null, expiresAt:null};
      }
    });
    const configured=this.configured();
    const valid=licenses.filter(l=>['Active','Permanent','Expiring soon'].includes(l.status));
    return { machineId, configured, active:configured&&valid.length>0, owner:configured&&valid.some(l=>l.type==='owner'), licenses };
  }
  // Informational audit history; only return bounded, validated metadata. It is
  // never used as an authorization input and never returns token/customer data.
  history() {
    privateDirectory(this.dir);
    const names=readdirSync(this.dir).filter(n=>/^event-[0-9a-f-]{36}\.json$/.test(n));
    if(names.length>10000) fail('STORAGE','Riwayat lisensi perlu diarsipkan oleh administrator.');
    const events=[];
    for(const name of names) {
      try {
        const event=JSON.parse(readPrivate(path.join(this.dir,name),2048));
        if(!event||!Number.isFinite(isoMillis(event.at))||!['activate','renew'].includes(event.action)||
          !UUID.test(event.licenseId)||!['owner','onboarding','router'].includes(event.type)||
          (event.type==='router'?!ID.test(event.routerDeviceId):event.routerDeviceId!==null)) continue;
        events.push({at:event.at,action:event.action,licenseId:event.licenseId,type:event.type,routerDeviceId:event.routerDeviceId});
      } catch { /* corrupted, missing, or unsafe event is not a valid history entry */ }
    }
    events.sort((a,b)=>b.at.localeCompare(a.at)||b.licenseId.localeCompare(a.licenseId));
    return events.slice(0,100);
  }
  importToken(token, {bootstrap=false}={}) {
    privateDirectory(this.dir);
    const lock=path.join(this.dir,'activation.lock');
    let fd;
    try { fd=openSync(lock,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600); }
    catch(e) { if(e.code==='EEXIST') fail('BUSY','Aktivasi sedang berlangsung. Coba lagi atau hubungi administrator.'); throw e; }
    try { return this._importLocked(token,{bootstrap}); }
    finally { closeSync(fd); unlinkSync(lock); }
  }
  _importLocked(token,{bootstrap}) {
    if(!this.configured()) fail('KEY_CONFIG','Public key vendor belum dipasang.');
    const p=verifyLicense(token.trim(),this.publicKeys,this.machineId,{now:this.checkClock()});
    const file=path.join(this.dir,slotFile(p));
    const existing=readOrNull(file);
    // Public endpoint can onboard a fresh installation, or renew its existing signed entitlement;
    // individual new router licenses require authenticated Super Admin.
    if(bootstrap && p.type==='router' && existing===null) fail('ADMIN_REQUIRED','Tambahkan lisensi router melalui License Center.');
    if(existing!==null) {
      let old;
      try{old=verifyLicense(existing,this.publicKeys,this.machineId,{now:this.now(),allowExpired:true});}catch{}
      if(old && slotFile(old)===slotFile(p) && existing!==token.trim() && Date.parse(old.issuedAt)>=Date.parse(p.issuedAt))
        fail('STALE_LICENSE','Lisensi pengganti harus memiliki tanggal terbit lebih baru.');
    }
    if(existing===token.trim()) return metadata(p,this.now());
    atomicWrite(file,token.trim());
    // Audit metadata is not authorization; no raw token or customer details are logged.
    const event={at:new Date(this.now()).toISOString(),action:existing===null?'activate':'renew',licenseId:p.licenseId,type:p.type,routerDeviceId:p.routerDeviceId};
    atomicWrite(path.join(this.dir,'event-'+randomUUID()+'.json'),JSON.stringify(event));
    return metadata(p,this.now());
  }
  requireOwner() {
    if(!this.configured()) fail('KEY_CONFIG','Public key vendor belum dipasang.');
    const p=this.readSlot('owner.lt');
    if(!p||p.type!=='owner'||p.expiresAt!==null) fail('OWNER_REQUIRED','Owner License permanen diperlukan.');
    return p;
  }
  assertRouter(routerId) {
    if(!this.configured()) fail('KEY_CONFIG','Public key vendor belum dipasang.');
    if(!ID.test(routerId)) fail('DEVICE_ID_UNAVAILABLE','Identitas MikroTik tidak tersedia.');
    // An invalid owner license must not invalidate an independently valid router license.
    try { const owner=this.readSlot('owner.lt'); if(owner?.type==='owner') return owner; } catch(e) {
      if(['CLOCK','CLOCK_ROLLBACK','STORAGE'].includes(e.code)) throw e;
    }
    const p=this.readSlot('router-'+routerId+'.lt',{routerId});
    if(!p) fail('UNLICENSED','MikroTik ini belum berlisensi.');
    return p;
  }
}
