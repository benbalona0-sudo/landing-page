import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {installNetworkMonitor} from './app/networkMonitor.ts';
import {initAuth} from './data/authStore.ts';
import {registerServiceWorker} from './lib/registerServiceWorker.ts';
import './index.css';

installNetworkMonitor();
initAuth();
registerServiceWorker();

createRoot(document.getElementById('root')!).render(<App />);
