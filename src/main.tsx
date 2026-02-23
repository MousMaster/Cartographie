import React from 'react';
import ReactDOM from 'react-dom/client';
import { CoreEngine }     from './core/CoreEngine';
import REGISTERED_MODULES from './modules/_registry';
import App from './app/App';

// Register modules BEFORE React renders so ModuleSelector sees them on first render
const engine = CoreEngine.getInstance();
REGISTERED_MODULES.forEach(mod => engine.registerModule(mod));

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
