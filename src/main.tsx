import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { dropOldOffers } from './oldOffers'
import './style.css'

dropOldOffers() // before anybody connects

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
