
import api from './axios'

// Submit a background RAG job
export const createRAGJob = async (department, query) => {
  const response = await api.post('/rag/jobs/', {
    department,
    query
  })

  return response.data
}

// Retrieve a specific RAG job
export const getRAGJobStatus = async (jobId) => {
  const response = await api.get(`/rag/jobs/${jobId}/`)

  return response.data
}

// Retrieve the authenticated user's recent RAG jobs
export const getRAGJobs = async () => {
  const response = await api.get('/rag/jobs/')

  return response.data
}
