
import { useEffect, useState } from 'react'
import { getCurrentUser } from '../api/auth'
import './Profile.css'

function Profile() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const data = await getCurrentUser()
        setUser(data)
      } catch (err) {
        setError(`Unable to load profile information: ${err.message}`)
      } finally {
        setLoading(false)
      }
    }

    fetchProfile()
  }, [])

  if (loading) return <p className="profile-message">Loading profile...</p>
  if (error) return <p className="profile-error">{error}</p>

  return (
    <div className="profile-container">
      <div className="profile-header">
        <h2>My Profile</h2>
        <p>View your account information.</p>
      </div>

      <div className="profile-card">
        <div className="profile-avatar">
          {user.username?.charAt(0).toUpperCase()}
        </div>

        <h3>{user.username}</h3>
        <span className="profile-role">{user.role}</span>

        <div className="profile-details">
          <div className="profile-detail">
            <label>Username</label>
            <span>{user.username || 'Not available'}</span>
          </div>

          <div className="profile-detail">
            <label>Email</label>
            <span>{user.email || 'Not provided'}</span>
          </div>

          <div className="profile-detail">
            <label>Role</label>
            <span>{user.role || 'Not available'}</span>
          </div>

          <div className="profile-detail">
            <label>Company</label>
            <span>{user.company_name || 'Not available'}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Profile
