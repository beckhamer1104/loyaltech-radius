export const MKS_ID: string;
export const MKS_NAME: string;
export interface MksPreferences {wifiName?:string;slogan?:string;csPhone?:string;loginURL?:string;agentColors?:Record<string,string>;priceColors?:Record<string,string>}
export function printMksNative(vouchers: unknown[], mode:'admin'|'agent', agent:{id?:string;name?:string}|null, company:{phone?:string|null}|null, logoURL?:string, loadPreferences?:()=>Promise<MksPreferences>,paper?:MksPaper|MksPrintOptions,action?:'print'|'preview'):Promise<void>;

import type {MksPrintOptions} from './mksPrintLayout.mjs';
export type MksPaper='A4'|'F4';
export function paperDimensions(paper?:MksPaper):{width:number;height:number;scale:number;pageWidth:number};
export function readPaperPreference(role:'admin'|'agent'):MksPaper;
export function savePaperPreference(role:'admin'|'agent',paper:MksPaper):void;
export function agentColor(key:string):string;
export function previewMksAgent(name:string,id:string,color:string,preferences?:MksPreferences):string;
