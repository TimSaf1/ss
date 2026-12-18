import React from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { init } from './lib/core'
import App from './App'
import './styles/core.css'
import './styles/app.css'

init()
createRoot(document.getElementById('root')).render(<HashRouter><App /></HashRouter>)
