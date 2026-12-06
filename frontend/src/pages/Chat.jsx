
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  createRAGJob,
  getRAGJobStatus,
  getRAGJobs
} from '../api/chat'
import './Chat.css'
import ReactMarkdown from 'react-markdown'

function Chat() {
  const [department, setDepartment] = useState('HR')
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState([])
  const [history, setHistory] = useState([])
  const [selectedJobId, setSelectedJobId] = useState(null)
  const [selectedJobStatus, setSelectedJobStatus] = useState(null)

  const [loading, setLoading] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(true)
  const [error, setError] = useState('')

  // Build messages from a previously saved job
  const buildMessagesFromJob = (job) => {
    const restoredMessages = [
      {
        id: `${job.job_id}-user`,
        role: 'user',
        content: job.query
      }
    ]

    if (job.status === 'COMPLETED') {
      restoredMessages.push({
        id: `${job.job_id}-assistant`,
        role: 'assistant',
        content: job.answer,
        observability: job.observability,
        sources: job.sources
      })
    }

    return restoredMessages
  }

  // Update a job inside the history list
  const updateHistoryJob = (updatedJob) => {
    setHistory((previousHistory) =>
      previousHistory.map((job) =>
        job.job_id === updatedJob.job_id
          ? { ...job, ...updatedJob }
          : job
      )
    )
  }

  // Fetch chat history when the page opens
  useEffect(() => {
    const loadChatHistory = async () => {
      try {
        setHistoryLoading(true)

        const response = await getRAGJobs()
        const jobs = response.jobs || []

        setHistory(jobs)

        if (jobs.length > 0) {
          // Prefer resuming a pending job after refresh.
          // Otherwise, open the most recent job.
          const pendingJob = jobs.find(
            (job) =>
              job.status === 'QUEUED' ||
              job.status === 'PROCESSING'
          )

          const jobToOpen = pendingJob || jobs[0]

          setSelectedJobId(jobToOpen.job_id)
          setSelectedJobStatus(jobToOpen.status)
          setDepartment(jobToOpen.department)
          setMessages(buildMessagesFromJob(jobToOpen))

          if (jobToOpen.status === 'FAILED') {
            setError(
              jobToOpen.error_message ||
              'This RAG job failed.'
            )
          }
        }
      } catch (err) {
        console.error('Failed to load chat history:', err)

        setError(
          'Unable to load chat history. Please refresh the page.'
        )
      } finally {
        setHistoryLoading(false)
      }
    }

    loadChatHistory()
  }, [])

  // Poll pending jobs.
  // This also resumes polling after a browser refresh.
  useEffect(() => {
    if (
      !selectedJobId ||
      !['QUEUED', 'PROCESSING'].includes(selectedJobStatus)
    ) {
      return
    }

    let cancelled = false

    const sleep = (milliseconds) =>
      new Promise((resolve) => setTimeout(resolve, milliseconds))

    const pollJob = async () => {
      setLoading(true)
      setError('')

      try {
        const pollingInterval = 2000
        const maxAttempts = 180

        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          await sleep(pollingInterval)

          if (cancelled) return

          const job = await getRAGJobStatus(selectedJobId)

          if (cancelled) return

          updateHistoryJob(job)

          if (job.status === 'COMPLETED') {
            setMessages(buildMessagesFromJob(job))
            setSelectedJobStatus('COMPLETED')
            setLoading(false)
            return
          }

          if (job.status === 'FAILED') {
            setSelectedJobStatus('FAILED')
            setError(
              job.error_message || 'RAG processing failed.'
            )
            setLoading(false)
            return
          }
        }

        if (!cancelled) {
          setError(
            'This request is taking longer than expected. ' +
            'You can return to this chat later to check its status.'
          )
          setLoading(false)
        }
      } catch (err) {
        if (!cancelled) {
          console.error('RAG polling error:', err)

          setError(
            err.response?.data?.detail ||
            err.message ||
            'Unable to retrieve the RAG job status.'
          )

          setLoading(false)
        }
      }
    }

    pollJob()

    return () => {
      cancelled = true
    }
  }, [selectedJobId, selectedJobStatus])

  // Start a new chat
  const handleNewChat = () => {
    if (loading) return

    setSelectedJobId(null)
    setSelectedJobStatus(null)
    setMessages([])
    setQuestion('')
    setError('')
    setLoading(false)
    setDepartment('HR')
  }

  // Select an existing chat from history
  const handleSelectJob = (job) => {
    setSelectedJobId(job.job_id)
    setSelectedJobStatus(job.status)
    setDepartment(job.department)
    setMessages(buildMessagesFromJob(job))
    setQuestion('')
    setError('')

    if (job.status === 'FAILED') {
      setError(
        job.error_message || 'This RAG job failed.'
      )
    }

    setLoading(
      job.status === 'QUEUED' ||
      job.status === 'PROCESSING'
    )
  }

  // Submit a new RAG question
  const handleSendMessage = async (e) => {
    e.preventDefault()

    const trimmedQuestion = question.trim()

    if (!trimmedQuestion || loading) {
      return
    }

    const userMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmedQuestion
    }

    setMessages([userMessage])
    setQuestion('')
    setError('')
    setLoading(true)

    // Clear the previously selected job
    setSelectedJobId(null)
    setSelectedJobStatus(null)

    try {
      // Step 1: Submit background RAG job
      const submittedJob = await createRAGJob(
        department,
        trimmedQuestion
      )

      const newJob = {
        job_id: submittedJob.job_id,
        query: trimmedQuestion,
        department,
        status: submittedJob.status,
        answer: '',
        sources: [],
        observability: {},
        error_message: '',
        created_at: new Date().toISOString()
      }

      // Step 2: Add the job to the history sidebar
      setHistory((previousHistory) => [
        newJob,
        ...previousHistory.filter(
          (job) => job.job_id !== newJob.job_id
        )
      ])

      // Step 3: Activate the polling effect
      setSelectedJobId(submittedJob.job_id)
      setSelectedJobStatus(submittedJob.status)

    } catch (err) {
      console.error('RAG job submission error:', err)

      setError(
        err.response?.data?.detail ||
        err.message ||
        'Unable to submit your question. Please try again.'
      )

      setLoading(false)
    }
  }

  const formatJobDate = (dateValue) => {
    if (!dateValue) return ''

    return new Date(dateValue).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  return (
    <div className="chat-page">

      {/* Sidebar */}
      <aside className="chat-sidebar">
        <h2>RAG Workspace</h2>

        <nav>
          <Link to="/dashboard">Dashboard</Link>
          <Link to="/documents">Documents</Link>
          <Link to="/chat" className="active">Chat</Link>
          <Link to="/settings">Settings</Link>
        </nav>

        {/* Chat History */}
        <div className="chat-history">

          <div className="chat-history-header">
            <h3>Chat History</h3>

            <button
              type="button"
              onClick={handleNewChat}
              disabled={loading}
            >
              + New Chat
            </button>
          </div>

          {historyLoading && (
            <p className="history-message">
              Loading history...
            </p>
          )}

          {!historyLoading && history.length === 0 && (
            <p className="history-message">
              No previous conversations.
            </p>
          )}

          {!historyLoading && history.map((job) => (
            <button
              type="button"
              key={job.job_id}
              className={`history-item ${
                selectedJobId === job.job_id ? 'selected' : ''
              }`}
              onClick={() => handleSelectJob(job)}
            >
              <span className="history-query">
                {job.query}
              </span>

              <span className="history-item-meta">
                <span className={`history-status ${job.status.toLowerCase()}`}>
                  {job.status}
                </span>

                <span>
                  {formatJobDate(job.created_at)}
                </span>
              </span>
            </button>
          ))}

        </div>
      </aside>

      {/* Main Chat Area */}
      <main className="chat-content">

        {/* Header */}
        <header className="chat-header">
          <div>
            <h1>AI Assistant</h1>
            <p>
              Ask questions about your company's knowledge base.
            </p>
          </div>

          <div className="department-selector">
            <label htmlFor="department">Department</label>

            <select
              id="department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              disabled={loading}
            >
              <option value="HR">HR</option>
              <option value="Engineering">Engineering</option>
              <option value="Security">Security</option>
              <option value="Policy">Policy</option>
            </select>
          </div>
        </header>

        {/* Messages */}
        <section className="chat-messages">

          {messages.length === 0 && !loading && (
            <div className="chat-welcome">
              <div className="welcome-icon">✦</div>

              <h2>How can I help you today?</h2>

              <p>
                Ask questions about your company's documents.
                I'll find relevant information and generate an answer.
              </p>
            </div>
          )}

          {messages.map((message) => (
            <div
              key={message.id}
              className={`chat-message ${message.role}`}
            >
              <div className="message-label">
                {message.role === 'user'
                  ? 'You'
                  : 'AI Assistant'}
              </div>

              <div className="message-bubble">
                {message.role === 'assistant' ? (
                  <ReactMarkdown>
                    {message.content}
                  </ReactMarkdown>
                ) : (
                  message.content
                )}
              </div>

              {/* Sources and response metadata */}
              {message.role === 'assistant' && (
                <>
                  {message.sources?.length > 0 && (
                    <div className="message-sources">
                      <h4>
                        Sources ({message.sources.length})
                      </h4>

                      {message.sources.map((source) => (
                        <details
                          className="source-card"
                          key={source.id}
                        >
                          <summary>
                            <span>
                              📄 {source.source_filename}
                            </span>

                            <span>
                              Page {
                                source.metadata?.page != null
                                  ? source.metadata.page + 1
                                  : '—'
                              }
                              {' '}of{' '}
                              {source.metadata?.total_pages ?? '—'}
                            </span>
                          </summary>

                          <p>{source.content}</p>
                        </details>
                      ))}
                    </div>
                  )}

                  {message.observability && (
                    <div className="message-meta">
                      Response time:{' '}
                      {(
                        message.observability.total_latency_ms / 1000
                      ).toFixed(2)} sec
                    </div>
                  )}
                </>
              )}
            </div>
          ))}

          {/* Loading indicator */}
          {loading && (
            <div className="chat-message assistant">
              <div className="message-label">
                AI Assistant
              </div>

              <div className="message-bubble typing-indicator">
                Processing your question...
              </div>
            </div>
          )}

          {/* Error message */}
          {error && (
            <div className="chat-error">
              {error}
            </div>
          )}

        </section>

        {/* Input */}
        <form
          className="chat-input-area"
          onSubmit={handleSendMessage}
        >
          <input
            type="text"
            placeholder="Ask something about your documents..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={loading}
          />

          <button
            type="submit"
            disabled={!question.trim() || loading}
          >
            {loading ? 'Processing...' : 'Send'}
          </button>
        </form>

        <p className="chat-disclaimer">
          AI-generated responses may contain inaccuracies.
          Verify important information.
        </p>

      </main>
    </div>
  )
}

export default Chat
