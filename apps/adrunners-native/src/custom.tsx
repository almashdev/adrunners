import type { ComponentType } from 'react';
import type { CustomBlocks } from '@almash/kit/native-app/Blocks';
import { Note } from './ui';
import { AreaLeadForm, CalculatorForm, ContactForm, RequestForm } from './screens/account/forms';
import { EstimateBlock } from './screens/account/estimate';
import { SEO_FORMS } from './screens/seo/index';
import { PauseButton, Panel, Street, type PanelProps, type Trade } from './blocks/Home';
import type { Quick } from './blocks/logic';

type FormProps = { props?: Record<string, string | number | boolean | null> };
/** Forms the pages show (a `custom` block named after the form). Built in the account area (src/screens/account/forms.tsx). */
const FORMS: Record<string, ComponentType<FormProps>> = {
  contact: ContactForm, calculator: CalculatorForm, request: RequestForm, estimate: EstimateBlock, 'area-lead': AreaLeadForm, ...SEO_FORMS
};

/** What the kit's view blocks lack: the pages' forms, the hero stage (quick start, door and street), the brand panels and the pause control. */
export const CUSTOM: CustomBlocks = {
  ...Object.fromEntries(Object.entries(FORMS).map(([key, F]) => [key, (props: Record<string, unknown>) => <F props={props as FormProps['props']} />])),
  'partner-signup': () => <Note kind="warn">This form opens from the Request tab.</Note>,
  street: (p, { go }) => <Street tag={p.tag as string | undefined} trades={p.trades as Trade[] | undefined} quick={p.quick as unknown as Quick | undefined} go={go} />,
  brandPanel: (p, { go }) => <Panel b={p as unknown as PanelProps} go={go} />,
  pause: () => <PauseButton />
};
