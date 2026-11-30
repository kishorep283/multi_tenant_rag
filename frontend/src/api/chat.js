
import api from './axios'

export const sendChatMessage = async (department, query) => {
  const response = await api.get('/rag/documents/retrieve/', {
    params: {
      department,
      query
    }
  })

  return response.data
}
