import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import BagToast from './BagToast.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    <BagToast />
  </StrictMode>,
)
