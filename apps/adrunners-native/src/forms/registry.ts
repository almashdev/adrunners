import type { ComponentType } from 'react';
import { SEO_FORMS } from '../screens/seo/index';

/** Forms the page blocks can show ({ kind: 'form', name }): contact, request, estimate, calculator and so on. The account area fills it. */
export const FORMS: Record<string, ComponentType<{ props?: Record<string, string | number | boolean | null> }>> = { ...SEO_FORMS };
