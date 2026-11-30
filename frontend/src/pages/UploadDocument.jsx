
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getCurrentUser } from '../api/auth'
import { uploadDocument } from '../api/documents'
import './UploadDocument.css'

function UploadDocument() {
  const [user, setUser] = useState(null)
  const [pageLoading, setPageLoading] = useState(true)

  const [file, setFile] = useState(null)
  const [department, setDepartment] = useState('')
  const [documentType, setDocumentType] = useState('')

  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(null)

  const navigate = useNavigate()

  const canUpload = (role) => {
    return ['OWNER', 'SUBADMIN'].includes(role)
  }

  useEffect(() => {
    const verifyUser = async () => {
      try {
        const userData = await getCurrentUser()

        if (!canUpload(userData.role)) {
          navigate('/dashboard', { replace: true })
          return
        }

        setUser(userData)
      } catch (err) {
        console.error('Failed to fetch user:', err)
        localStorage.removeItem('token')
        navigate('/login', { replace: true })
      } finally {
        setPageLoading(false)
      }
    }

    verifyUser()
  }, [navigate])

  const handleFileChange = (event) => {
    const selectedFile = event.target.files?.[0]

    setError('')
    setSuccess(null)

    if (!selectedFile) {
      setFile(null)
      return
    }

    if (!selectedFile.name.toLowerCase().endsWith('.pdf')) {
      setFile(null)
      setError('Only PDF files are allowed.')
      event.target.value = ''
      return
    }

    if (selectedFile.size > 15 * 1024 * 1024) {
      setFile(null)
      setError('File size must not exceed 15 MB.')
      event.target.value = ''
      return
    }

    setFile(selectedFile)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()

    setError('')
    setSuccess(null)

    if (!file || !department || !documentType) {
      setError('Please select a PDF, department, and document type.')
      return
    }

    const formData = new FormData()
    formData.append('file', file)
    formData.append('department', department)
    formData.append('document_type', documentType)

    try {
      setUploading(true)

      const response = await uploadDocument(formData)

      setSuccess(response)
      setFile(null)
      setDepartment('')
      setDocumentType('')

      // Clear the native file input after successful upload
      event.target.reset()
    } catch (err) {
      console.error('Document upload failed:', err)

      const responseData = err.response?.data
      const message =
        responseData?.detail ||
        (typeof responseData === 'object'
          ? Object.values(responseData).flat().join(' ')
          : null) ||
        'Upload failed. Please try again.'

      setError(message)
    } finally {
      setUploading(false)
    }
  }

  if (pageLoading) {
    return <div className="upload-loading">Loading...</div>
  }

  if (!user || !canUpload(user.role)) {
    return null
  }

  return (
    <div className="upload-page">

      <aside className="upload-sidebar">
        <h2>RAG Workspace</h2>

        <nav>
          <Link to="/dashboard">Dashboard</Link>
          <Link to="/documents">Documents</Link>
          <Link to="/documents/upload" className="active">
            Upload Document
          </Link>
          <Link to="/chat">Chat</Link>
          <Link to="/settings">Settings</Link>
        </nav>

        <div className="upload-sidebar-user">
          <p>{user.username}</p>
          <span>{user.role}</span>
        </div>
      </aside>

      <main className="upload-content">

        <header className="upload-header">
          <div>
            <h1>Upload Document</h1>
            <p>Add a PDF to your company's knowledge base.</p>
          </div>

          <Link to="/documents" className="back-button">
            ← Back to Documents
          </Link>
        </header>

        <section className="upload-card">
          <form onSubmit={handleSubmit}>

            <div className="upload-field">
              <label htmlFor="document-file">PDF Document</label>

              <input
                id="document-file"
                type="file"
                accept=".pdf,application/pdf"
                onChange={handleFileChange}
                disabled={uploading}
              />

              <small>PDF only. Maximum file size: 15 MB.</small>

              {file && (
                <p className="selected-file">
                  Selected: {file.name}
                </p>
              )}
            </div>

            <div className="upload-field">
              <label htmlFor="department">Department</label>

              <select
                id="department"
                value={department}
                onChange={(event) => setDepartment(event.target.value)}
                disabled={uploading}
              >
                <option value="">Select department</option>
                <option value="HR">HR</option>
                <option value="Engineering">Engineering</option>
                <option value="Security">Security</option>
                <option value="Policy">Policy</option>
              </select>
            </div>

            <div className="upload-field">
              <label htmlFor="document-type">Document Type</label>

              <select
                id="document-type"
                value={documentType}
                onChange={(event) => setDocumentType(event.target.value)}
                disabled={uploading}
              >
                <option value="">Select document type</option>
                <option value="Policy">Policy</option>
                <option value="Handbook">Handbook</option>
                <option value="SOP">SOP</option>
                <option value="Report">Report</option>
                <option value="Other">Other</option>
              </select>
            </div>

            {error && (
              <div className="upload-error">
                {error}
              </div>
            )}

            {success && (
              <div className="upload-success">
                <h3>Document uploaded successfully!</h3>
                <p>{success.filename}</p>
                <p>Status: {success.status}</p>
                <p>{success.detail}</p>

                <button
                  type="button"
                  className="view-documents-button"
                  onClick={() => navigate('/documents')}
                >
                  View Documents
                </button>
              </div>
            )}

            <button
              type="submit"
              className="submit-upload-button"
              disabled={uploading}
            >
              {uploading ? 'Uploading...' : 'Upload Document'}
            </button>

          </form>
        </section>

      </main>
    </div>
  )
}

export default UploadDocument
