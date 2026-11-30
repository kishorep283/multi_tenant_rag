import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Documents from './pages/Documents'
import UploadDocument from './pages/UploadDocument'
import Chat from './pages/Chat'
import './App.css'
import { Routes, Route, Navigate } from 'react-router-dom'
function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/documents" element={<Documents />} />
      <Route path="/documents/upload" element={<UploadDocument />} />
      <Route path="/chat" element={<Chat />} />
    </Routes>
  )
}

export default App
