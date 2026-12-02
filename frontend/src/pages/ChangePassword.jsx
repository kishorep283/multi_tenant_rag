
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { changePassword } from '../api/auth'
import './ChangePassword.css'

function ChangePassword() {
  const navigate = useNavigate()

  const [formData, setFormData] = useState({
    old_password: '',
    new_password: '',
    confirm_password: ''
  })

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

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

    if (formData.new_password !== formData.confirm_password) {
      setError('New passwords do not match.')
      return
    }

    setLoading(true)

    try {
      const response = await changePassword(formData)

      setSuccess(response.message)

      // The backend deletes the old authentication token.
      localStorage.removeItem('token')

      setTimeout(() => {
        navigate('/login')
      }, 1500)

    } catch (err) {
      const data = err.response?.data

      if (data?.old_password) {
        setError(data.old_password[0])
      } else if (data?.new_password) {
        setError(data.new_password[0])
      } else if (data?.confirm_password) {
        setError(data.confirm_password[0])
      } else if (data?.detail) {
        setError(data.detail)
      } else {
        setError('Unable to change password. Please try again.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="change-password-container">
      <div className="change-password-card">

        <h2>Change Password</h2>
        <p>Update your account password securely.</p>

        {error && (
          <div className="password-error">{error}</div>
        )}

        {success && (
          <div className="password-success">{success}</div>
        )}

        <form onSubmit={handleSubmit}>

          <div className="form-group">
            <label>Current Password</label>
            <input
              type="password"
              name="old_password"
              value={formData.old_password}
              onChange={handleChange}
              placeholder="Enter current password"
              required
            />
          </div>

          <div className="form-group">
            <label>New Password</label>
            <input
              type="password"
              name="new_password"
              value={formData.new_password}
              onChange={handleChange}
              placeholder="Enter new password"
              minLength={8}
              required
            />
          </div>

          <div className="form-group">
            <label>Confirm New Password</label>
            <input
              type="password"
              name="confirm_password"
              value={formData.confirm_password}
              onChange={handleChange}
              placeholder="Confirm new password"
              required
            />
          </div>

          <button type="submit" disabled={loading}>
            {loading ? 'Updating...' : 'Change Password'}
          </button>

          <button
            type="button"
            className="cancel-button"
            onClick={() => navigate('/dashboard')}
          >
            Cancel
          </button>

        </form>
      </div>
    </div>
  )
}

export default ChangePassword
