import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { UnitProvider } from './context/UnitContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { LanguageProvider } from './context/LanguageContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <UnitProvider>
      <LanguageProvider>
        <App />
      </LanguageProvider>
    </UnitProvider>
  </ThemeProvider>
);
