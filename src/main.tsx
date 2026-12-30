// Page zoom-in bondho (2026-12-30): ctrl+wheel / pinch diye page zoom hobe na,
// editor-er bhitore video frame zoom controls alada bhabe cholbe.
window.addEventListener('wheel',e=>{if(e.ctrlKey)e.preventDefault()},{passive:false});
window.addEventListener('gesturestart',e=>e.preventDefault());
window.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&['+','=','-','_'].includes(e.key))e.preventDefault()});
import React from 'react';import {createRoot} from 'react-dom/client';import App from './App';import './index.css';createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>)
