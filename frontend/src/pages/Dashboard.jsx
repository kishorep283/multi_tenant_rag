
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getCurrentUser } from '../api/auth'
import './Dashboard.css'

function Dashboard() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const data = await getCurrentUser()
        setUser(data)
      } catch (error) {
        console.error('Failed to fetch user:', error)

        localStorage.removeItem('token')
        navigate('/login')
      } finally {
        setLoading(false)
      }
    }

    fetchUser()
  }, [navigate])

  if (loading) {
    return <div>Loading dashboard...</div>
  }

  if (!user) {
    return null
  }
  
  const canAccessDocuments = [
        'OWNER',
        'ADMIN',
        'SUBADMIN',
      ].includes(user.role)
  const isSuperuser = user.role === 'SUPERUSER' || user.is_superuser === true
  return (
    <div className="dashboard">
      <aside className="sidebar">
        <h2>RAG Workspace</h2>

        <nav>
          <a className="active" href="/dashboard">
            Dashboard
          </a>
          {isSuperuser && (
            <a href="/register-company">
              Register Company
            </a>
          )}

          {canAccessDocuments && (
            <a href="/documents/upload">Upload Documents</a>
          )}

          {canAccessDocuments && (
            <a href="/documents">Documents</a>
          )}
          <a href="/chat">Chat</a>
          <a href="/settings">Settings</a>
          <a href="/change-password">Change Password</a>
        </nav>
      </aside>

      <main className="dashboard-content">
        <header className="dashboard-header">
          <h2>Dashboard</h2>

          <div>
            {user.username} ({user.role})
          </div>
        </header>

        <section className="welcome-section">
          <h1>Welcome, {user.username}!</h1>

          <p>
            Company: {user.company_name || 'Platform Administration'}
          </p>
        </section>

        <section className="quick-actions">
          <h2>Quick Actions</h2>

          {['OWNER', 'ADMIN'].includes(user.role) && (
            <div className="action-card">
              <h3>Upload Documents</h3>
              <p>Add PDF documents to your knowledge base.</p>
            </div>
          )}

          <div className="action-card">
            <h3>Start Chatting</h3>
            <p>Ask questions based on your uploaded documents.</p>
          </div>
        </section>
      </main>
    </div>
  )
}

export default Dashboard
