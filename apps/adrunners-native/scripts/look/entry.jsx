import React from 'react';
import { createRoot } from 'react-dom/client';
import App from '../../App';
import { authChanged, go, navigationRef } from '../../src/nav';

Object.assign(window, { __go: go, __auth: authChanged, __nav: navigationRef });
createRoot(document.getElementById('root')).render(<App />);
