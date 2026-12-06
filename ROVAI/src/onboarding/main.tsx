import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

// The sidecar tokens switch theme on [data-theme]; follow the system setting here.
const media = window.matchMedia('(prefers-color-scheme: dark)');
const apply = () => document.documentElement.setAttribute('data-theme', media.matches ? 'dark' : 'light');
apply();
media.addEventListener('change', apply);

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(<App />);
}
