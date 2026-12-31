export const POLL_MS:number;
export const HISTORY_MS:number;
export type BandwidthPoint={time:number;rxMbps:number|null;txMbps:number|null};
export type BandwidthSample={timestamp:string;rxBps:number;txBps:number};
export function appendBandwidth(history:BandwidthPoint[],sample:BandwidthSample,now?:number):BandwidthPoint[];
export function bandwidthStats(points:BandwidthPoint[]):{rxAvg:number;txAvg:number;rxPeak:number;txPeak:number}|null;
