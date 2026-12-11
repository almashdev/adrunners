import type { ComponentType } from 'react';
import type { RouteProps } from '../registry';
import { PlaceLeadForm } from './PlaceLeadForm';

/** REQ-094 seo area: screen file name -> component (the names used in parity/seo.json). Every page of the area is a block page (PageScreen). */
export const SEO_SCREENS: Record<string, ComponentType<RouteProps>> = {};
/** The forms the area's pages show ({ kind: 'form', name }); added to FORMS in ../../forms/registry.ts. */
export const SEO_FORMS = { 'place-lead': PlaceLeadForm };
