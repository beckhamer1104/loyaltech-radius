import 'server-only';
import { LicenseStore } from './core.mjs';
import publicKeys from './trusted-keys.json';
// Production trust anchors are bundled at build time; no env switch or runtime "owner bypass".
export const licenseStore = new LicenseStore({dir:'/var/data/salfanet/license',publicKeys});
