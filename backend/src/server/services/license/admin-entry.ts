import 'server-only';
import { LicenseError } from './core.mjs';
import { licenseStore } from './store';
import { licenseError } from './http';

// Signed entitlement required *before* any direct admin sign-in attempt or credential write.
export function assertAdminEntryAllowed() {
  const { configured, active } = licenseStore.list();
  if (!configured || !active) throw new LicenseError('LICENSE_REQUIRED','Aktivasi Lisensi LoyalTech diperlukan.');
}

export function adminEntryResponse() {
  try {
    assertAdminEntryAllowed();
    return null;
  } catch (error) {
    return licenseError(error);
  }
}
