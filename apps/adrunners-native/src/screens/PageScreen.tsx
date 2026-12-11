import { ViewScreen } from '@almash/kit/native-app/ViewScreen';
import { api } from '../session';
import { withViewUrl } from '../api';
import { go } from '../nav';
import { CUSTOM } from '../custom';
import type { RouteProps } from './registry';

const views = withViewUrl(api);
/** Any website page: the server answers a kit view document (/api/m/v1/v/<path>) from the data the site reads, and the kit screen draws it.
 *  The path keeps its "#id", so a link such as "/#areas" opens the page and scrolls to the section. A missing page answers 404 with its own document. */
export const PageScreen = ({ path }: RouteProps) => <ViewScreen path={path || '/'} views={views} go={go} custom={CUSTOM} />;
