import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, randomUUID } from 'node:crypto';
import { mkdtempSync, mkdirSync, rmSync, readFileSync, writeFileSync, symlinkSync, chmodSync, readdirSync, cpSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { LicenseStore, verifyLicense, keyIdForKey, makeServerMachineId, isChrBoardName, parseNewRouterIdentityRequest, makeRouterDeviceId } from '../src/server/services/license/core.mjs';

const CREATED=Date.parse('2027-01-01T00:00:00.000Z');
const MACHINE='0123456789abcdef0123456789abcdef';
const publicKey=generateKeyPairSync('ed25519');
const pem=publicKey.publicKey.export({type:'spki',format:'pem'}).toString();
const keyId=keyIdForKey(pem);
const keys={[keyId]:pem};
function lab(t,publicKeys=keys){
  const dir=mkdtempSync(path.join(tmpdir(),'lt-license-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  let now=CREATED;
  const store=new LicenseStore({dir,publicKeys,machineIdSource:()=>MACHINE,now:()=>now});
  const machineId=store.machineId;
  function newToken(extra={},pair=publicKey){
    const payload={version:1,product:'loyaltech-radius',licenseId:randomUUID(),keyId,serverMachineId:machineId,type:'onboarding',customerId:'test-customer',issuedAt:new Date(now).toISOString(),expiresAt:null,routerDeviceId:null,...extra};
    const msg='LT1.'+Buffer.from(JSON.stringify(payload)).toString('base64url');
    return msg+'.'+sign(null,Buffer.from(msg,'ascii'),pair.privateKey).toString('base64url');
  }
  return {dir,store,machineId,newToken,setNow:value=>{now=value}};
}
function code(expected){return error=>error.code===expected}

test('Machine ID remains stable across process reconstruction; different machine or installation differs',t=>{
  const {dir,machineId}=lab(t);
  const mk=()=>new LicenseStore({dir,publicKeys:keys,machineIdSource:()=>MACHINE,now:()=>CREATED});
  assert.equal(mk().machineId,machineId);
  const uuid=readFileSync(path.join(dir,'installation-id'),'utf8');
  assert.notEqual(makeServerMachineId('a'.repeat(32),uuid),machineId);
  assert.notEqual(makeServerMachineId(MACHINE,randomUUID()),machineId);
  assert.throws(()=>makeServerMachineId('0'.repeat(32),uuid),code('MACHINE_ID_UNAVAILABLE'));
});
test('RouterBOARD serial case stable; CHR separate namespace; invalid identity refused',()=>{
  assert.equal(makeRouterDeviceId('routerboard','rb12abc'),makeRouterDeviceId('routerboard','RB12ABC'));
  assert.notEqual(makeRouterDeviceId('routerboard','AB-CD'),makeRouterDeviceId('chr','AB-CD'));
  for(const id of [null,undefined,'','UNKNOWN','00000','192.168.0.1'])assert.throws(()=>makeRouterDeviceId('chr',id),code('DEVICE_ID_UNAVAILABLE'));
});
test('CHR board classifier recognizes the real QEMU name without matching unrelated boards',()=>{
  for(const board of ['CHR','chr',' CHR ','CHR QEMU Standard PC (i440FX + PIIX, 1996)','CHR VMware','chr Hyper-V']) {
    assert.equal(isChrBoardName(board),true,board);
  }
  for(const board of [null,undefined,{},'', 'CHRouter','CHR123','RB951G-2HnD','x86','xCHR','Router CHR']) {
    assert.equal(isChrBoardName(board),false,String(board));
  }
  const systemId='AbCd1234XYZ';
  assert.equal(makeRouterDeviceId('chr',systemId),makeRouterDeviceId('chr',systemId.toUpperCase()));
  assert.notEqual(makeRouterDeviceId('chr',systemId),makeRouterDeviceId('routerboard',systemId));
  assert.throws(()=>makeRouterDeviceId('chr',undefined),code('DEVICE_ID_UNAVAILABLE'));
});
test('Pre-registration identity request accepts only a bounded numeric IPv4 credential request',()=>{
  const valid={mode:'new',ipAddress:'172.31.205.1',username:'api-user',password:'example',port:8728};
  assert.deepEqual(parseNewRouterIdentityRequest(valid),{ipAddress:valid.ipAddress,username:valid.username,password:valid.password,port:valid.port});
  assert.equal(parseNewRouterIdentityRequest({...valid,port:8729}).port,8729);
  for(const body of [null,[],{}, {...valid,routerId:'existing'}, {...valid,command:'/system/reset-configuration'},
    {...valid,ipAddress:'localhost'},{...valid,ipAddress:'127.0.0.1'},{...valid,ipAddress:'169.254.169.254'},
    {...valid,ipAddress:'0.0.0.0'},{...valid,ipAddress:'224.0.0.1'},{...valid,ipAddress:'::1'},
    {...valid,ipAddress:'169.254.1.1'},{...valid,port:'8728'},{...valid,port:0},{...valid,port:65536},
    {...valid,username:' '},{...valid,password:'x'.repeat(513)},{...valid,password:'a\n'}])
    assert.throws(()=>parseNewRouterIdentityRequest(body),code('FORMAT'));
});
test('Production trust anchor absent: fails closed without private/test key',t=>{
  const {store,newToken}=lab(t,{});
  assert.equal(store.list().configured,false);
  assert.equal(store.list().active,false);
  assert.throws(()=>store.importToken(newToken()),code('KEY_CONFIG'));
  assert.throws(()=>store.requireOwner(),code('KEY_CONFIG'));
});
test('Bootstrap onboarding permits activation but no router management',t=>{
  const {store,newToken}=lab(t);
  const router=makeRouterDeviceId('routerboard','RBD00041');
  assert.equal(store.list().active,false);
  assert.equal(store.importToken(newToken(),{bootstrap:true}).status,'Permanent');
  assert.equal(store.list().active,true);
  assert.throws(()=>store.assertRouter(router),code('UNLICENSED'));
  assert.throws(()=>store.requireOwner(),code('OWNER_REQUIRED'));
});
test('Malformed and forged signatures fail; machine mismatch rejected',t=>{
  const {store,newToken,machineId}=lab(t);
  const pair=generateKeyPairSync('ed25519');
  assert.throws(()=>store.importToken(newToken({},pair)),code('INVALID_SIGNATURE'));
  assert.throws(()=>store.importToken(newToken({serverMachineId:'F'.repeat(64)})),code('MACHINE_MISMATCH'));
  const token=newToken(),parts=token.split('.');
  const decoded=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'));decoded.type='owner';
  const modified=parts[0]+'.'+Buffer.from(JSON.stringify(decoded)).toString('base64url')+'.'+parts[2];
  assert.throws(()=>verifyLicense(modified,keys,machineId,{now:CREATED}),code('INVALID_SIGNATURE'));
  assert.throws(()=>store.importToken('x'.repeat(8193)),code('FORMAT'));
  assert.throws(()=>store.importToken(newToken({keyId:'0'.repeat(32)})),code('UNKNOWN_KEY'));
});
test('Multiple physical routers require separate licenses, not a local editable slot',t=>{
  const {store,newToken,dir}=lab(t);
  const one=makeRouterDeviceId('routerboard','ROUTER01'),two=makeRouterDeviceId('chr','XYZZ-345Z');
  store.importToken(newToken(),{bootstrap:true});
  const token=newToken({type:'router',routerDeviceId:one});
  assert.throws(()=>store.importToken(token,{bootstrap:true}),code('ADMIN_REQUIRED'));
  store.importToken(token);
  assert.equal(store.assertRouter(one).routerDeviceId,one);
  assert.throws(()=>store.assertRouter(two),code('UNLICENSED'));
  writeFileSync(path.join(dir,'router-'+two+'.lt'),token,{mode:0o600});
  assert.throws(()=>store.assertRouter(two),code('DEVICE_MISMATCH'));
  store.importToken(newToken({type:'router',routerDeviceId:two}));
  assert.equal(store.assertRouter(two).routerDeviceId,two);
  assert.equal(store.list().licenses.filter(item=>item.type==='router').length,2);
});
test('Expiration cutoff precise, expired router does not affect other licensed router',t=>{
  const {store,newToken,setNow}=lab(t);
  const one=makeRouterDeviceId('routerboard','R1AB'),two=makeRouterDeviceId('routerboard','R2AB');
  const expiresAt=new Date(CREATED+1000).toISOString();
  store.importToken(newToken({type:'router',routerDeviceId:one,expiresAt}));
  store.importToken(newToken({type:'router',routerDeviceId:two}));
  setNow(CREATED+999);assert.equal(store.assertRouter(one).routerDeviceId,one);
  setNow(CREATED+1000);assert.throws(()=>store.assertRouter(one),code('EXPIRED'));
  assert.equal(store.assertRouter(two).routerDeviceId,two);
  assert.equal(store.list().active,true);
  assert.equal(store.list().licenses.find(item=>item.routerDeviceId===one).status,'Expired');
});
test('Permanent owner signed key grants any identified router; timed owner refused',t=>{
  const {store,newToken}=lab(t);
  assert.throws(()=>store.importToken(newToken({type:'owner',expiresAt:new Date(CREATED+1000).toISOString()})),code('FORMAT'));
  store.importToken(newToken({type:'owner'}));
  assert.equal(store.requireOwner().type,'owner');
  assert.equal(store.assertRouter(makeRouterDeviceId('chr','ABC123')).type,'owner');
  assert.equal(store.assertRouter(makeRouterDeviceId('routerboard','OTHER01')).type,'owner');
  assert.equal(store.list().owner,true);
});
test('Persistent state survives restart; renewal replaces old signed token, old issue rejected',t=>{
  const {store,newToken,setNow,dir}=lab(t);
  const router=makeRouterDeviceId('routerboard','ZZZZ00');
  const first=newToken({type:'router',routerDeviceId:router,expiresAt:new Date(CREATED+1000).toISOString()});
  store.importToken(first);
  setNow(CREATED+2000);
  const later=newToken({type:'router',routerDeviceId:router});
  store.importToken(later,{bootstrap:true});
  const restart=new LicenseStore({dir,publicKeys:keys,machineIdSource:()=>MACHINE,now:()=>CREATED+2000});
  assert.equal(restart.assertRouter(router).expiresAt,null);
  assert.throws(()=>restart.importToken(first),code('EXPIRED'));
  const eventsBefore=readdirSync(dir).filter(f=>f.startsWith('event-')).length;
  restart.importToken(later);
  assert.equal(readdirSync(dir).filter(f=>f.startsWith('event-')).length,eventsBefore);
  const stale=newToken({type:'router',routerDeviceId:router,issuedAt:new Date(CREATED).toISOString()});
  assert.throws(()=>restart.importToken(stale),code('STALE_LICENSE'));
});
test('Clock rollback detected; future issue rejected; corrupted private file not accepted',t=>{
  const {store,newToken,setNow,dir}=lab(t);
  const router=makeRouterDeviceId('routerboard','ROR0123');
  assert.throws(()=>store.importToken(newToken({issuedAt:new Date(CREATED+3600000).toISOString()})),code('NOT_YET_VALID'));
  store.importToken(newToken({type:'router',routerDeviceId:router}));
  setNow(CREATED+3600000);
  assert.equal(store.assertRouter(router).type,'router');
  setNow(CREATED);
  assert.throws(()=>store.assertRouter(router),code('CLOCK_ROLLBACK'));
  setNow(CREATED+3600000);
  const file=path.join(dir,'router-'+router+'.lt');
  chmodSync(file,0o644);
  assert.throws(()=>store.assertRouter(router),code('STORAGE'));
  rmSync(file);symlinkSync('/etc/machine-id',file);
  assert.throws(()=>store.assertRouter(router));
});


test('Private backup restores entitlement on the same installation, never on another machine',t=>{
  const {store,dir,newToken}=lab(t);
  const router=makeRouterDeviceId('routerboard','BACKUP12');
  store.importToken(newToken({type:'router',routerDeviceId:router}));
  const parent=mkdtempSync(path.join(tmpdir(),'lt-restore-test-'));
  t.after(()=>rmSync(parent,{recursive:true,force:true}));
  const restored=path.join(parent,'restored');
  // cpSync does not promise to preserve the source directory mode.
  // A protected restore must create the destination as private before copying.
  mkdirSync(restored,{mode:0o700});
  cpSync(dir,restored,{recursive:true,preserveTimestamps:true});
  assert.equal(statSync(restored).mode&0o777,0o700);
  assert.equal(statSync(path.join(restored,'router-'+router+'.lt')).mode&0o777,0o600);
  const same=new LicenseStore({dir:restored,publicKeys:keys,machineIdSource:()=>MACHINE,now:()=>CREATED});
  assert.equal(same.machineId,store.machineId);
  assert.equal(same.assertRouter(router).routerDeviceId,router);
  const other=new LicenseStore({dir:restored,publicKeys:keys,machineIdSource:()=> 'a'.repeat(32),now:()=>CREATED});
  assert.throws(()=>other.assertRouter(router),code('MACHINE_MISMATCH'));
});
test('Audit history is metadata-only and excludes corrupt and symlinked files',t=>{
  const {store,dir,newToken,setNow}=lab(t);
  const router=makeRouterDeviceId('routerboard','HISTORY01');
  store.importToken(newToken({type:'router',routerDeviceId:router}));
  setNow(CREATED+2000);
  const replacement=newToken({type:'router',routerDeviceId:router});
  store.importToken(replacement);
  writeFileSync(path.join(dir,'event-'+randomUUID()+'.json'),'not JSON',{mode:0o600});
  symlinkSync('/etc/machine-id',path.join(dir,'event-'+randomUUID()+'.json'));
  const entries=store.history();
  assert.deepEqual(entries.map(e=>e.action),['renew','activate']);
  for(const entry of entries) assert.deepEqual(Object.keys(entry).sort(),['action','at','licenseId','routerDeviceId','type']);
  assert.equal(JSON.stringify(entries).includes(replacement),false);
  assert.equal(JSON.stringify(entries).includes('test-customer'),false);
});
