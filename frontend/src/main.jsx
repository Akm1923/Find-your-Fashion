import React from 'react';
import ReactDOM from 'react-dom/client';

import App from './App.jsx';
import Landing from './pages/Landing.jsx';
import { usePath } from './router.jsx';
import './index.css';

/** "/" → marketing landing page, "/app" → the working product. */
function Root() {
  const path = usePath();
  return path.startsWith('/app') ? <App /> : <Landing />;
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
