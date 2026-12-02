
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { registerCompany } from '../api/company'
import './RegisterCompany.css'

function RegisterCompany() {
//   const navigate = useNavigate()

  const [formData, setFormData] = useState({
    company_name: '',
    username: '',
    email: '',
    password: ''
  })

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)

    try {
      const response = await registerCompany(formData)

      setSuccess(
        `Company "${response.company.name}" and owner "${response.username}" registered successfully!`
      )

      setFormData({
        company_name: '',
        username: '',
        email: '',
        password: ''
      })
    } catch (err) {
      const data = err.response?.data

      if (data && typeof data === 'object') {
        const messages = Object.entries(data).map(
          ([field, errors]) =>
            `${field}: ${Array.isArray(errors) ? errors.join(', ') : errors}`
        )

        setError(messages.join(' | '))
      } else {
        setError('Unable to register company. Please try again.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="register-company-page">
      <div className="register-company-card">

        <div className="register-company-header">
          <h1>Register Company</h1>
          <p>Create a new company and its first owner account.</p>
        </div>

        {error && (
          <div className="register-error">{error}</div>
        )}

        {success && (
          <div className="register-success">{success}</div>
        )}

        <form onSubmit={handleSubmit}>

          <div className="register-form-group">
            <label>Company Name</label>
            <input
              type="text"
              name="company_name"
              placeholder="Enter company name"
              value={formData.company_name}
              onChange={handleChange}
              required
            />
          </div>

          <div className="register-form-group">
            <label>Owner Username</label>
            <input
              type="text"
              name="username"
              placeholder="Enter owner username"
              value={formData.username}
              onChange={handleChange}
              required
            />
          </div>

          <div className="register-form-group">
            <label>Owner Email</label>
            <input
              type="email"
              name="email"
              placeholder="Enter owner email"
              value={formData.email}
              onChange={handleChange}
            />
          </div>

          <div className="register-form-group">
            <label>Temporary Password</label>
            <input
              type="password"
              name="password"
              placeholder="Enter temporary password"
              value={formData.password}
              onChange={handleChange}
              minLength={8}
              required
            />
          </div>

          <button type="submit" disabled={loading}>
            {loading ? 'Registering...' : 'Register Company'}
          </button>

        </form>

        <Link to="/dashboard" className="register-back-link">
          Back to Dashboard
        </Link>

      </div>
    </div>
  )
}

export default RegisterCompany
