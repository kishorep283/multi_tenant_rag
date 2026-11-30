
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getCurrentUser } from '../api/auth'
import { getDocumentStats, getDocuments } from '../api/documents'
import './Documents.css'

function Documents() {
  const [user, setUser] = useState(null)
  const [stats, setStats] = useState(null)
  const [documents, setDocuments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const navigate = useNavigate()

  const canAccessDocuments = (role) => {
    return ['OWNER', 'SUBADMIN'].includes(role)
  }

  useEffect(() => {
    const fetchPageData = async () => {
      // First verify the logged-in user
      try {
        const userData = await getCurrentUser()

        if (!canAccessDocuments(userData.role)) {
          navigate('/dashboard', { replace: true })
          return
        }

        setUser(userData)
      } catch (error) {
        console.error('Failed to fetch user:', error)

        localStorage.removeItem('token')
        navigate('/login', { replace: true })
        return
      }

      // Then fetch document statistics and document list
      try {
        const [statsData, documentsData] = await Promise.all([
          getDocumentStats(),
          getDocuments()
        ])

        setStats(statsData)
        setDocuments(documentsData)
      } catch (error) {
        console.error('Failed to fetch documents:', error)
        setError('Unable to load documents. Please try again.')
      } finally {
        setLoading(false)
      }
    }

    fetchPageData()
  }, [navigate])

  if (loading) {
    return <div className="documents-loading">Loading documents...</div>
  }

  if (!user || !canAccessDocuments(user.role)) {
    return null
  }

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  }

  const getStatusClass = (status) => {
    return status.toLowerCase()
  }

  return (
    <div className="documents-page">

      {/* Sidebar */}
      <aside className="documents-sidebar">
        <h2>RAG Workspace</h2>

        <nav>
          <Link to="/dashboard">Dashboard</Link>
          <Link to="/documents" className="active">Documents</Link>
          <Link to="/chat">Chat</Link>
          <Link to="/settings">Settings</Link>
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
            <p>Manage your company's knowledge base.</p>
          </div>

          <Link to="/documents/upload" className="upload-button">
            + Upload Document
          </Link>
        </header>

        {/* Error */}
        {error && (
          <div className="documents-error">
            {error}
          </div>
        )}

        {/* Summary Cards */}
        <section className="document-stats">

          <div className="document-stat-card">
            <span>Total Documents</span>
            <h2>{stats?.total_documents ?? 0}</h2>
          </div>

          <div className="document-stat-card">
            <span>In Progress</span>
            <h2>
              {(stats?.queued ?? 0) + (stats?.processing ?? 0)}
            </h2>
          </div>

          <div className="document-stat-card">
            <span>Completed</span>
            <h2>{stats?.ready ?? 0}</h2>
          </div>

          <div className="document-stat-card">
            <span>Failed</span>
            <h2>{stats?.failed ?? 0}</h2>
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
                  <th>Document Type</th>
                  <th>Status</th>
                  <th>Uploaded By</th>
                  <th>Uploaded On</th>
                </tr>
              </thead>

              <tbody>
                {documents.length > 0 ? (
                  documents.map((document) => (
                    <tr key={document.id}>
                      <td>{document.original_filename}</td>

                      <td>
                        {document.department || '—'}
                      </td>

                      <td>
                        {document.document_type || '—'}
                      </td>

                      <td>
                        <span className={`document-status ${getStatusClass(document.status)}`}>
                          {document.status}
                        </span>
                      </td>

                      <td>{document.uploaded_by || 'Unknown'}</td>

                      <td>{formatDate(document.created_at)}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="6" className="empty-documents">
                      <div className="empty-state">
                        <div className="empty-icon">📄</div>
                        <h3>No documents found</h3>
                        <p>
                          Upload your first document to build your knowledge base.
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>

            </table>
          </div>

        </section>

      </main>
    </div>
  )
}

export default Documents
