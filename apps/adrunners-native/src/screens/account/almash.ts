// "Sign in with Almash" for advertisers (REQ-114): the Almash hub in the phone's own browser, then back by the app link.
import { browserSignIn } from '../../browser-signin';
import { setToken } from '../../session';
import { almashWords } from './almash-words';
import { acct } from './controls';

export const almash = browserSignIn({ key: 'adrunners.almash.pkce', start: '/account/almash/start', back: '/app/account-callback', words: almashWords, again: almashWords('expired'),
  exchange: acct.almash, refused: (a) => a.error, keep: setToken });
