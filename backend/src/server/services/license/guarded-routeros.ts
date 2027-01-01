import 'server-only';
import { RouterOSAPI as NativeRouterOSAPI } from 'node-routeros';
import { protectRouterConnection } from './router-connection-guard.mjs';
import { identifyConnectedRouter } from './router-device';
import { LicenseError } from './core.mjs';
import { licenseStore } from './store';

// All application management clients use this same class. The only raw
// transport retained elsewhere is the read-only identity/recovery helper
// (and separately documented accounting continuity paths).
export class RouterOSAPI extends NativeRouterOSAPI {
  constructor(...args: ConstructorParameters<typeof NativeRouterOSAPI>) {
    super(...args);
    protectRouterConnection(this,{
      identify: identifyConnectedRouter,
      assertEntitlement: id => licenseStore.assertRouter(id),
      error: (code,message) => new LicenseError(code,message),
    });
  }
}
