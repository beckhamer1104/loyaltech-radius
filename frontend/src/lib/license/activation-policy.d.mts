export function isAdminEntryPath(pathname:string):boolean;
export function readActivationState(options:{backendUrl:string;request?:typeof fetch;timeoutMs?:number}):Promise<'active'|'inactive'|'unavailable'>;
