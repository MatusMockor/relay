import '@relay/ui/styles.css';
import './styles/index.css';
import './styles/mail.css';
import './styles/swipe.css';
import './styles/thread.css';
import './styles/compose.css';
import './styles/recipients.css';
import './styles/tasks.css';
import './styles/search.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createAppDependencies } from './composition/create-app-dependencies';

const container = document.getElementById('root');

if (container !== null) {
  createRoot(container).render(
    <StrictMode>
      <App dependencies={createAppDependencies()} />
    </StrictMode>,
  );
}
