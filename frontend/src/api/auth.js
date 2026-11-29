
import api from './axios'

export const getCurrentUser = async () => {
  const response = await api.get('/api/accounts/me/')
  return response.data
}
