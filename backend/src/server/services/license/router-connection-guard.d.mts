export interface GuardableRouterConnection {
 connected:boolean;
 connect(...args:any[]):Promise<any>;
 write(...args:any[]):Promise<any[]>;
 close(...args:any[]):Promise<any>;
 on(event:string,listener:(...args:any[])=>void):unknown;
}
export function protectRouterConnection<T extends GuardableRouterConnection>(api:T, options:{
 identify(reader:{write(...args:any[]):Promise<any[]>}):Promise<{deviceId:string}>;
 assertEntitlement(id:string):unknown;
 error(code:string,message:string):Error;
}):T;
