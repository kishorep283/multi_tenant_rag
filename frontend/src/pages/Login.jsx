
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api from '../api/axios'
import './Login.css'

function Login() {

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const navigate = useNavigate()

  const handleLogin = async (e) => {
    e.preventDefault()

    setError('')
    setLoading(true)

    try {
      const response = await api.post('/api/accounts/login/', {
        username: email,
        password: password
      })

      const token = response.data.token

      localStorage.setItem('token', token)

      navigate('/dashboard')

    } catch (err) {
      setError(
        err.response?.data?.non_field_errors?.[0] ||
        'Login failed. Please check your credentials.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-container">

      <div className="login-card">

        <div className="login-header">
          <h1>Knowledge AI</h1>
          <p>Enterprise Knowledge Assistant</p>
        </div>

        <h2>Welcome back</h2>
        <p className="login-subtitle">
          Sign in to access your company's knowledge base.
        </p>

        <form onSubmit={handleLogin}>

          <div className="form-group">
            <label>Email address</label>
            <input
              type="text"
              placeholder="Enter username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {error && <p className="login-error">{error}</p>}

          <button
            type="submit"
            className="login-button"
            disabled={loading}
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>

        </form>

        <p className="register-link">
          Don't have an account? <Link to="/register">Create one</Link>
        </p>

      </div>

    </div>
  )
}

export default Login
