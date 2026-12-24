import type { ComponentType } from 'react';
import type { CustomBlocks } from './view/Blocks';
import { AreaLeadForm, CalculatorForm, ContactForm, PartnerSignupForm, RequestForm } from './screens/account/forms';
import { EstimateBlock } from './screens/account/estimate';
import { SEO_FORMS } from './screens/seo/index';
import { PauseButton, Panel, Street, type PanelProps } from './blocks/Home';

type FormProps = { props?: Record<string, string | number | boolean | null> };
/** Forms the pages show (a `custom` block named after the form). Built in the account area (src/screens/account/forms.tsx). */
const FORMS: Record<string, ComponentType<FormProps>> = {
  contact: ContactForm, calculator: CalculatorForm, request: RequestForm, estimate: EstimateBlock, 'area-lead': AreaLeadForm, 'partner-signup': PartnerSignupForm, ...SEO_FORMS
};

/** What the view blocks lack: the pages' forms, the street of doors, the brand panels and the pause control. */
export const CUSTOM: CustomBlocks = {
  ...Object.fromEntries(Object.entries(FORMS).map(([key, F]) => [key, (props: Record<string, unknown>) => <F props={props as FormProps['props']} />])),
  street: (p) => <Street tag={p.tag as string | undefined} />,
  brandPanel: (p, { go }) => <Panel b={p as unknown as PanelProps} go={go} />,
  pause: () => <PauseButton />
};
