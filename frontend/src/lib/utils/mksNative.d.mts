export const MKS_ID: string;
export const MKS_NAME: string;
export function printMksNative(vouchers: unknown[], mode: 'admin'|'agent', agent: {name?:string}|null, company: {phone?:string|null}|null, logoURL?: string): Promise<void>;
