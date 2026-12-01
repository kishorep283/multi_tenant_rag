import { useState } from 'react'
import { Link } from 'react-router-dom'
import { sendChatMessage } from '../api/chat'
import './Chat.css'
import ReactMarkdown from 'react-markdown'
function Chat() {
  const [department, setDepartment] = useState('HR')
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSendMessage = async (e) => {
    e.preventDefault()

    const trimmedQuestion = question.trim()

    if (!trimmedQuestion || loading) {
      return
    }

    // Add user's message to the conversation
    const userMessage = {
      id: Date.now(),
      role: 'user',
      content: trimmedQuestion
    }

    setMessages((previousMessages) => [
      ...previousMessages,
      userMessage
    ])

    setQuestion('')
    setError('')
    setLoading(true)

    try {
      // Send question to the RAG backend
      const response = await sendChatMessage(
        department,
        trimmedQuestion
      )

      // Add AI response to the conversation
      const assistantMessage = {
        id: Date.now() + 1,
        role: 'assistant',
        content: response.answer,
        observability: response.observability,
        sources: response.sources
      }

      setMessages((previousMessages) => [
        ...previousMessages,
        assistantMessage
      ])

    } catch (error) {
      console.error('Chat API error:', error)

      setError(
        error.response?.data?.detail ||
        'Unable to generate a response. Please try again.'
      )
    } finally {
      setLoading(false)
    }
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
      </aside>

      {/* Main Chat Area */}
      <main className="chat-content">

        {/* Header */}
        <header className="chat-header">
          <div>
            <h1>AI Assistant</h1>
            <p>Ask questions about your company's knowledge base.</p>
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

          {messages.length === 0 && (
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
                {message.role === 'user' ? 'You' : 'AI Assistant'}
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
                      <h4>Sources ({message.sources.length})</h4>

                      {message.sources.map((source) => (
                        <details
                          className="source-card"
                          key={source.id}
                        >
                          <summary>
                            <span>📄 {source.source_filename}</span>

                            <span>
                              Page {source.metadata?.page != null
                                ? source.metadata.page + 1
                                : '—'}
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
                      {(message.observability.total_latency_ms / 1000).toFixed(2)} sec
                    </div>
                  )}
                </>
              )}

            </div>
          ))}

          {/* Loading indicator */}
          {loading && (
            <div className="chat-message assistant">
              <div className="message-label">AI Assistant</div>

              <div className="message-bubble typing-indicator">
                Generating response...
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
            {loading ? 'Thinking...' : 'Send'}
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
