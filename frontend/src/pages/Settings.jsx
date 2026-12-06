
import { Link } from 'react-router-dom'
import './Settings.css'

function Settings() {
  return (
    <div className="settings-container">
      <div className="settings-header">
        <h2>Settings</h2>
        <p>Manage your account and company information.</p>
      </div>

      <div className="settings-grid">

        <Link to="/settings/profile" className="settings-card">
          <div className="settings-icon">👤</div>
          <h3>Profile</h3>
          <p>View your account information and personal details.</p>
          <span>View Profile →</span>
        </Link>

        <Link to="/settings/security" className="settings-card">
          <div className="settings-icon">🔒</div>
          <h3>Security</h3>
          <p>Manage your password and account security.</p>
          <span>Manage Security →</span>
        </Link>

        <Link to="/settings/company" className="settings-card">
          <div className="settings-icon">🏢</div>
          <h3>Company</h3>
          <p>View your organization's information and details.</p>
          <span>View Company →</span>
        </Link>

      </div>
    </div>
  )
}

export default Settings
