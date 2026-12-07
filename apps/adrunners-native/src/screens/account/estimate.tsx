import { EstimateForm } from './forms';
import type { EstimateConfig } from './api';

/** The estimate form on its own (a page block): an inquiry without calculator choices. */
export function EstimateBlock({ props }: { props?: Record<string, string | number | boolean | null> }) {
  const tab = props?.tab === 'Printing' || props?.tab === 'Distribution' ? props.tab : 'Bundle Both';
  return <EstimateForm config={{ tab } as EstimateConfig} />;
}
