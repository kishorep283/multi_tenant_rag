import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Documents from './pages/Documents'
import UploadDocument from './pages/UploadDocument'
import Chat from './pages/Chat'
import RegisterCompany from './pages/RegisterCompany'
import ChangePassword from './pages/ChangePassword'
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
      <Route path="/register-company" element={<RegisterCompany />} />
      <Route path="/change-password" element={<ChangePassword />} />
    </Routes>
  )
}

export default App
