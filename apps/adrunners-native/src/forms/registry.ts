import type { ComponentType } from 'react';
import { SEO_FORMS } from '../screens/seo/index';
import { AreaLeadForm, CalculatorForm, ContactForm, RequestForm } from '../screens/account/forms';
import { EstimateBlock } from '../screens/account/estimate';

type FormProps = { props?: Record<string, string | number | boolean | null> };
/** Forms the page blocks can show ({ kind: 'form', name }). Built in the account area (src/screens/account/forms.tsx). */
export const FORMS: Record<string, ComponentType<FormProps>> = {
  contact: ContactForm, calculator: CalculatorForm, request: RequestForm, estimate: EstimateBlock, 'area-lead': AreaLeadForm, ...SEO_FORMS
};
