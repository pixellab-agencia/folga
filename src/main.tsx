import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './estilos.css'
import App from './App'
import { carregar } from './lib/armazem'
import { iniciarNuvem } from './lib/nuvem'
import { lerEnderecoInicial } from './lib/convite'
import { UiProvider } from './ui/base'

lerEnderecoInicial()
registerSW({ immediate: true })
void carregar().then(() => {
  iniciarNuvem()
  createRoot(document.getElementById('raiz')!).render(<StrictMode><UiProvider><App /></UiProvider></StrictMode>)
})
