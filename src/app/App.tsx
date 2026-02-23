// ─── App ──────────────────────────────────────────────────────────────────────
// Two-page navigation: 'home' (module selection) → 'map' (cartographic view).
// No router needed — simple useState page switch.

import React, { useState } from 'react';
import HomePage    from './HomePage';
import MapView     from './MapView';
import MapToolbar  from './MapToolbar';
import ModuleRenderer from './ModuleRenderer';

type Page = 'home' | 'map';

const App: React.FC = () => {
  const [page, setPage] = useState<Page>('home');

  if (page === 'home') {
    return <HomePage onLaunch={() => setPage('map')} />;
  }

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative', overflow: 'hidden' }}>
      <MapView />
      <MapToolbar onBack={() => setPage('home')} />
      <ModuleRenderer />
    </div>
  );
};

export default App;
