
import api from './axios'

export const registerCompany = async (companyData) => {
  const response = await api.post('/api/accounts/register/', companyData)
  return response.data
}
