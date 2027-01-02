import type { ComponentType } from 'react';
import type { RouteProps } from '../registry';
import { AccountScreen } from './AccountScreen';
import { NotificationsScreen } from './NotificationsScreen';
import { TokenNotificationsScreen } from './TokenNotificationsScreen';
import { ConfirmScreen } from './ConfirmScreen';
import { PasswordScreen } from './PasswordScreen';
import { ResetPasswordScreen } from './ResetPasswordScreen';
import { SignInScreen } from './SignInScreen';
import { SignUpScreen } from './SignUpScreen';
import { MyRequestScreen } from './MyRequestScreen';
import { PayScreen } from './PayScreen';
import { RequestScreen } from './RequestScreen';
import { ReviewScreen } from './ReviewScreen';
import { InvoiceScreen } from './InvoiceScreen';
import { GiftCardScreen } from './GiftCardScreen';
import { GiftCardsScreen } from './GiftCardsScreen';
import { UnsubscribeScreen } from './UnsubscribeScreen';

/** REQ-094 account area: screen file name -> component (the names used in parity/account.json). */
export const ACCOUNT_SCREENS: Record<string, ComponentType<RouteProps>> = {
  AccountScreen, NotificationsScreen, TokenNotificationsScreen, ConfirmScreen, PasswordScreen, ResetPasswordScreen, SignInScreen, SignUpScreen, MyRequestScreen, PayScreen, RequestScreen, ReviewScreen, UnsubscribeScreen, InvoiceScreen, GiftCardsScreen, GiftCardScreen
};
