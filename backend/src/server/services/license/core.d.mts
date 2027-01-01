export const PRODUCT: 'loyaltech-radius';
export const MAX_TOKEN_LENGTH: number;
export type LicenseType = 'router' | 'onboarding' | 'owner';
export type LicensePayload = { version:1; product:typeof PRODUCT; licenseId:string; keyId:string; serverMachineId:string; type:LicenseType; customerId:string; issuedAt:string; expiresAt:string|null; routerDeviceId:string|null };
export type LicenseMetadata = {type:LicenseType; routerDeviceId:string|null; status:string; licenseId:string|null; issuedAt:string|null; expiresAt:string|null};
export class LicenseError extends Error { constructor(code:string,message:string); code:string; }
export function makeServerMachineId(machineId:string,installationId:string):string;
export function isChrBoardName(boardName:unknown):boolean;
export function parseNewRouterIdentityRequest(body:unknown):{ipAddress:string;username:string;password:string;port:number};
export function makeRouterDeviceId(kind:'routerboard'|'chr',rawIdentifier:unknown):string;
export function keyIdForKey(key:unknown):string;
export function verifyLicense(token:string,publicKeys:Record<string,string>,machineId:string,options?:{now?:number;allowExpired?:boolean;routerId?:string}):LicensePayload;
export class LicenseStore {
 constructor(options:{dir:string;publicKeys:Record<string,string>;machineIdSource?:()=>string;now?:()=>number});
 readonly machineId:string;
 configured():boolean;
 checkClock():number;
 list():{machineId:string;configured:boolean;active:boolean;owner:boolean;licenses:LicenseMetadata[]};
 history():{at:string;action:'activate'|'renew';licenseId:string;type:LicenseType;routerDeviceId:string|null}[];
 importToken(token:string,options?:{bootstrap?:boolean}):LicenseMetadata;
 requireOwner():LicensePayload;
 assertRouter(routerId:string):LicensePayload;
}
