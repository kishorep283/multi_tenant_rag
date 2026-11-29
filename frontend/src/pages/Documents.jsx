
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getCurrentUser } from '../api/auth'
import './Documents.css'

function Documents() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  const navigate = useNavigate()

  const canAccessDocuments = (role) => {
    return ['OWNER', 'SUBADMIN'].includes(role)
  }

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const data = await getCurrentUser()

        if (!canAccessDocuments(data.role)) {
          navigate('/dashboard', { replace: true })
          return
        }

        setUser(data)
      } catch (error) {
        console.error('Failed to fetch user:', error)

        localStorage.removeItem('token')
        navigate('/login', { replace: true })
      } finally {
        setLoading(false)
      }
    }

    fetchUser()
  }, [navigate])

  if (loading) {
    return <div className="documents-loading">Loading documents...</div>
  }

  if (!user || !canAccessDocuments(user.role)) {
    return null
  }

  return (
    <div className="documents-page">

      {/* Sidebar */}
      <aside className="documents-sidebar">
        <h2>RAG Workspace</h2>

        <nav>
          <Link to="/dashboard">
            Dashboard
          </Link>

          <Link to="/documents" className="active">
            Documents
          </Link>

          <Link to="/chat">
            Chat
          </Link>

          <Link to="/settings">
            Settings
          </Link>
        </nav>

        <div className="sidebar-user">
          <p>{user.username}</p>
          <span>{user.role}</span>
        </div>
      </aside>

      {/* Main Content */}
      <main className="documents-content">

        {/* Header */}
        <header className="documents-header">
          <div>
            <h1>Documents</h1>
            <p>
              Manage your company's knowledge base.
            </p>
          </div>

          <Link
            to="/documents/upload"
            className="upload-button"
          >
            + Upload Document
          </Link>
        </header>

        {/* Summary Cards */}
        <section className="document-stats">

          <div className="document-stat-card">
            <span>Total Documents</span>
            <h2>--</h2>
          </div>

          <div className="document-stat-card">
            <span>Processing</span>
            <h2>--</h2>
          </div>

          <div className="document-stat-card">
            <span>Completed</span>
            <h2>--</h2>
          </div>

          <div className="document-stat-card">
            <span>Failed</span>
            <h2>--</h2>
          </div>

        </section>

        {/* Document List */}
        <section className="document-list-section">

          <div className="document-list-header">
            <div>
              <h2>All Documents</h2>
              <p>Documents uploaded to your workspace</p>
            </div>
          </div>

          <div className="document-table-wrapper">
            <table className="document-table">

              <thead>
                <tr>
                  <th>Document Name</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th>Uploaded On</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <td colSpan="5" className="empty-documents">
                    <div className="empty-state">
                      <div className="empty-icon">📄</div>
                      <h3>Document list not connected yet</h3>
                      <p>
                        We'll connect your Django document-list
                        API here in the next step.
                      </p>
                    </div>
                  </td>
                </tr>
              </tbody>

            </table>
          </div>

        </section>

      </main>
    </div>
  )
}

export default Documents
