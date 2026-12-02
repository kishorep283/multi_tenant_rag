
import api from './axios'

export const getCurrentUser = async () => {
  const response = await api.get('/api/accounts/me/')
  return response.data
}

export const changePassword = async (passwordData) => {
  const response = await api.post(
    '/api/accounts/change-password/',
    passwordData
  )
  return response.data
}