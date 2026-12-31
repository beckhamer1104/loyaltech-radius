export const MKS_ID: string;
export const MKS_NAME: string;
export interface MksPreferences {wifiName?:string;slogan?:string;csPhone?:string;loginURL?:string;agentColors?:Record<string,string>;priceColors?:Record<string,string>}
export function printMksNative(vouchers: unknown[], mode:'admin'|'agent', agent:{id?:string;name?:string}|null, company:{phone?:string|null}|null, logoURL?:string, loadPreferences?:()=>Promise<MksPreferences>):Promise<void>;
