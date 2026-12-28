import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const THEME_KEY = 'sudnoya-theme';
const savedTheme =
  typeof window !== 'undefined' && window.localStorage.getItem(THEME_KEY) === 'dark'
    ? 'dark'
    : 'light';
document.documentElement.setAttribute('data-theme', savedTheme);

createRoot(document.getElementById('root')!).render(<App />);
