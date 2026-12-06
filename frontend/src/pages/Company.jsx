
import { useEffect, useState } from 'react'
import { getCurrentUser } from '../api/auth'
import './Company.css'

function Company() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const fetchCompanyDetails = async () => {
      try {
        const data = await getCurrentUser()
        setUser(data)
      } catch (err) {
        setError(`Unable to load company information: ${err.message}`)
      } finally {
        setLoading(false)
      }
    }

    fetchCompanyDetails()
  }, [])

  if (loading) {
    return <p className="company-message">Loading company details...</p>
  }

  if (error) {
    return <p className="company-error">{error}</p>
  }

  return (
    <div className="company-container">

      <div className="company-header">
        <h2>Company Details</h2>
        <p>View your organization's information.</p>
      </div>

      <div className="company-card">

        <div className="company-icon">🏢</div>

        <h3>{user.company_name || 'Company'}</h3>
        <span className="company-status">Registered Organization</span>

        <div className="company-details">

          <div className="company-detail">
            <label>Company Name</label>
            <span>{user.company_name || 'Not available'}</span>
          </div>

          <div className="company-detail">
            <label>Company ID</label>
            <span>{user.company_id ?? 'Not available'}</span>
          </div>

        </div>

      </div>
    </div>
  )
}

export default Company
