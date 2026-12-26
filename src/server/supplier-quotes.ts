import 'server-only';
import { createSupplierQuotes } from '@almash/kit/supplier-quotes/server';
import { storage } from '@/integrations/storage';
import { Refusal } from './db';
import { crossSite } from './request';
import { door, type DoorStaff } from './staff';

// Supplier prices side by side (kit supplier-quotes, REQ-112): the print work of a run. The database decides who works with them.
export const supplierQuotes = createSupplierQuotes<DoorStaff>({
  door: (staff, kind, name, p) => door(staff, kind, name, p),
  store: async () => { const s = await storage(); if (!s) throw new Refusal('Files cannot be saved right now. Save the quote without the file.'); return s; },
  isRefusal: (e): e is Error => e instanceof Refusal,
  crossSite
});
