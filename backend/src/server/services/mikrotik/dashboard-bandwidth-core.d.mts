export type RouterInterface = {name:string;type:string;running:boolean;disabled:boolean};
export function validInterfaceName(name:unknown): name is string;
export function parseInterfaces(rows:unknown): RouterInterface[];
export function parseTraffic(rows:unknown,name:string): {rxBps:number;txBps:number};
export class BandwidthBusy extends Error {}
export function createBandwidthCoordinator(options?:{now?:()=>number;maxEntries?:number;maxConcurrent?:number;sampleTtl?:number;listTtl?:number;failureTtl?:number}): {
 read<T>(routerId:string,interfaceName:string|null,load:()=>Promise<T>):Promise<T>;
};
