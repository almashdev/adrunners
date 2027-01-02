// React Native for a browser: react-native-web with the phone's parts filled in, the phone's Platform, and larger text (?text=1.35).
export * from 'rnw';
import * as R from 'rnw';
import React from 'react';

const os = localStorage.getItem('look:os') || 'ios', scale = Number(localStorage.getItem('look:text') || 1);
export const Linking = { ...R.Linking, openURL: async (u) => { (window.__opened ??= []).push(u); }, addEventListener: (_t, f) => { window.__link = f; return { remove() {} }; }, getInitialURL: async () => null, openSettings: async () => {} };
export const Alert = { alert: (t, m, btns) => { (window.__alerts ??= []).push([t, m]); (btns || []).filter((x) => x.style !== 'cancel').pop()?.onPress?.(); } };
export const Platform = { ...R.Platform, OS: os, select: (o) => o[os] ?? o.native ?? o.default };
export const PermissionsAndroid = {};
export const TurboModuleRegistry = { get: () => null, getEnforcing: () => ({}) };
export const requireNativeComponent = () => R.View;
export const Switch = (p) => React.createElement(R.Switch, { activeThumbColor: '#fff', ...p });
const Inside = React.createContext(false);
const bigger = (Of, box) => React.forwardRef(function Bigger({ maxFontSizeMultiplier: most, adjustsFontSizeToFit: _a, ...p }, ref) {
  const s = R.StyleSheet.flatten(p.style) ?? {}, k = Math.min(scale, most || 9), inside = React.useContext(Inside);
  const size = s.fontSize ?? (inside && !box ? undefined : 14);
  const style = scale === 1 || size === undefined ? p.style : [p.style, { fontSize: size * k }, s.lineHeight ? { lineHeight: s.lineHeight * k } : null];
  return React.createElement(Inside.Provider, { value: true }, React.createElement(Of, { ...p, style, ref }));
});
export const useWindowDimensions = () => ({ ...R.useWindowDimensions(), fontScale: scale });
export const Text = bigger(R.Text, false), TextInput = bigger(R.TextInput, true);
