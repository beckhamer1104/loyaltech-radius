export type MksPaper = 'A4'|'F4'|'Legal'|'Custom';
export type MksPrintRole = 'admin'|'agent';
export type MksPrintOptions = {
 paper:MksPaper; orientation:'landscape'|'portrait';customWidth:number;customHeight:number;
 mode:'original'|'fit'|'flow';rows:number;columns:number;
 marginTop:number;marginBottom:number;marginLeft:number;marginRight:number;gapX:number;gapY:number;
 autoFit:boolean;centerX:boolean;centerY:boolean;cutLines:boolean;border:boolean;background:boolean;
};
export const PAGE_GUARD_MM:number;
export const PAPER_SIZES:Readonly<Record<Exclude<MksPaper,'Custom'>,readonly number[]>>;
export const ORIGINAL_CARD_MM:Readonly<{width:number;height:number}>;
export const DEFAULT_PRINT_OPTIONS:Readonly<MksPrintOptions>;
export const MIKHMON_FLOW_PRESET:Readonly<Partial<MksPrintOptions>>;
export type MksPrintLayout={options:MksPrintOptions;pageWidth:number;pageHeight:number;printableWidth:number;printableHeight:number;columns:number;rows:number;perPage:number;width:number;height:number;scale:number;baseWidth:number;baseHeight:number;portraitCard:boolean;gridWidth:number;gridHeight:number;offsetX:number;offsetY:number};
export function normalizePrintOptions(value?:Partial<MksPrintOptions>|MksPaper):MksPrintOptions;
export function calculatePrintLayout(value?:Partial<MksPrintOptions>|MksPaper):MksPrintLayout;
export function readPrintPreference(role:MksPrintRole,userId?:string):MksPrintOptions;
export function savePrintPreference(role:MksPrintRole,userId:string|undefined,value:MksPrintOptions):void;
