import { ViewScreen } from '@almash/kit/native-app/ViewScreen';
import { api } from '../session';
import { go } from '../nav';
import { CUSTOM } from '../custom';
import type { RouteProps } from './registry';

/** Any website page: the server answers a kit view document (/api/m/v1/v/<path>) from the data the site reads, and the kit screen draws it. */
export const PageScreen = ({ path }: RouteProps) => <ViewScreen path={path.split('#')[0] || '/'} views={api} go={go} custom={CUSTOM} />;
