
import { Link } from 'react-router-dom'
import './Security.css'

function Security() {
  return (
    <div className="security-container">

      <div className="security-header">
        <h2>Security Settings</h2>
        <p>Manage your account security and password.</p>
      </div>

      <div className="security-card">

        <div className="security-card-icon">🔒</div>

        <div className="security-card-content">
          <h3>Password</h3>
          <p>
            Keep your account secure by regularly updating your password.
          </p>
        </div>

        <Link to="/settings/change-password" className="security-action">
          Change Password →
        </Link>

      </div>

    </div>
  )
}

export default Security
