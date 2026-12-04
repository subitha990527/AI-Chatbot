
import { useState, useEffect } from "react";
import { Send, Plus, Bot, User, Trash2, Copy, RefreshCw, Pencil, LogOut } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";

function App() {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [copied, setCopied] = useState(false);
  const [responseCopied, setResponseCopied] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editText, setEditText] = useState("");


    // Authentication states
  const [token, setToken] = useState(() =>
    localStorage.getItem("token")
  );

  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("user"));
    } catch {
      return null;
    }
  });

  const [authMode, setAuthMode] = useState("login");
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);


    // Handle login and signup
  const handleAuthSubmit = async (e) => {
    e.preventDefault();

    setAuthError("");
    setAuthLoading(true);

    try {
      const endpoint =
        authMode === "signup" ? "signup" : "login";

      const requestBody =
        authMode === "signup"
          ? {
              name: authName,
              email: authEmail,
              password: authPassword,
            }
          : {
              email: authEmail,
              password: authPassword,
            };

      const response = await fetch(
        `http://localhost:5000/api/auth/${endpoint}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(requestBody),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Authentication failed");
      }

      // Store login details
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));

      setToken(data.token);
      setUser(data.user);

      // Clear form
      setAuthName("");
      setAuthEmail("");
      setAuthPassword("");

    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthLoading(false);
    }
  };


    // Handle logout
  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    setToken(null);
    setUser(null);

    setMessages([]);
    setConversations([]);
    setConversationId(null);
    setMessage("");
  };


  const handleCopyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);

      setTimeout(() => {
        setCopied(false);
      }, 1500);
    } catch (error) {
      console.error("Failed to copy code:", error);
    }
  };


  const handleCopyResponse = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setResponseCopied(true);

      setTimeout(() => {
        setResponseCopied(false);
      }, 1500);
    } catch (error) {
      console.error("Failed to copy response:", error);
    }
  };


  useEffect(() => {
    const fetchConversations = async () => {
      try {
        if (!token) return;

        const response = await fetch(
          "http://localhost:5000/api/conversations",
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error("Failed to fetch conversations");
        }

        const data = await response.json();
        setConversations(data);
      } catch (error) {
        console.error("Fetch conversations error:", error);
      }
    };

    fetchConversations();
  }, [token]);


  // Load a previous conversation
  const handleLoadConversation = async (id) => {
    try {
        const response = await fetch(
          `http://localhost:5000/api/conversations/${id}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

      if (!response.ok) {
        throw new Error("Failed to load conversation");
      }

      const data = await response.json();

      setConversationId(data._id);

      setMessages(
        data.messages.map((msg, index) => ({
          id: Date.now() + index,
          text: msg.text,
          sender: msg.role === "user" ? "user" : "bot",
          timestamp: msg.timestamp,
        }))
      );
    } catch (error) {
      console.error("Load conversation error:", error);
    }
  };

  // Delete a conversation
  const handleDeleteConversation = async (id) => {

    if (!window.confirm("Are you sure you want to delete this conversation?")) {
      return;
    }

    try {
        const response = await fetch(
          `http://localhost:5000/api/conversations/${id}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

      if (!response.ok) {
        throw new Error("Failed to delete conversation");
      }

      // Remove the deleted conversation from the sidebar
      setConversations((prev) =>
        prev.filter((conversation) => conversation._id !== id)
      );

      // Clear chat if the deleted conversation is currently open
      if (conversationId === id) {
        setMessages([]);
        setConversationId(null);
      }
    } catch (error) {
      console.error("Delete conversation error:", error);
    }
  };

  // Send message to backend
  
  const handleSend = async (e) => {
    e.preventDefault();

    if (!message.trim() || loading) return;

    const userMessage = message.trim();

    const updatedMessages = [
      ...messages,
      {
        id: Date.now(),
        text: userMessage,
        sender: "user",
        timestamp: new Date().toISOString(),
      },
    ];

    setMessages(updatedMessages);
    setMessage("");
    setLoading(true);

    try {
      // Send messages to Gemini
      const response = await fetch("http://localhost:5000/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          messages: updatedMessages.map((msg) => ({
            role: msg.sender === "user" ? "user" : "model",
            text: msg.text,
          })),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Something went wrong");
      }

        const botMessage = {
          id: Date.now() + 1,
          text: data.reply,
          sender: "bot",
          timestamp: new Date().toISOString(),
        };

      const finalMessages = [...updatedMessages, botMessage];

      setMessages(finalMessages);

      // Save conversation in MongoDB
      const saveResponse = await fetch(
        "http://localhost:5000/api/conversations",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            messages: finalMessages.map((msg) => ({
              role: msg.sender === "user" ? "user" : "model",
              text: msg.text,
              timestamp: msg.timestamp,
            })),
            conversationId: conversationId,
          }),
        }
      );

      if (!saveResponse.ok) {
        throw new Error("Chat response received, but saving failed.");
      }

      const savedData = await saveResponse.json();

      setConversationId(savedData.conversationId);

      console.log("Conversation saved:", savedData.conversationId);

      // Refresh conversation list
      const conversationsResponse = await fetch(
        "http://localhost:5000/api/conversations",
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const conversationsData = await conversationsResponse.json();
      setConversations(conversationsData);

    } catch (error) {
      console.error("Error:", error);

      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 2,
          text: error.message || "Unable to connect to the server.",
          sender: "bot",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };


  const handleRegenerate = async (messageIndex) => {
    if (loading) return;

    const userQuestion = messages[messageIndex - 1];

    if (!userQuestion || userQuestion.sender !== "user") return;

    const previousMessages = messages.slice(0, messageIndex);

    setLoading(true);

    try {
      const response = await fetch("http://localhost:5000/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          messages: previousMessages.map((msg) => ({
            role: msg.sender === "user" ? "user" : "model",
            text: msg.text,
          })),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Something went wrong");
      }

      const newBotMessage = {
        id: Date.now(),
        text: data.reply,
        sender: "bot",
        timestamp: new Date().toISOString(),
      };

      const updatedMessages = [
        ...previousMessages,
        newBotMessage,
        ...messages.slice(messageIndex + 1),
      ];

      setMessages(updatedMessages);

      const saveResponse = await fetch(
        "http://localhost:5000/api/conversations",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            messages: updatedMessages.map((msg) => ({
              role: msg.sender === "user" ? "user" : "model",
              text: msg.text,
              timestamp: msg.timestamp,
            })),
            conversationId,
          }),
        }
      );

      if (!saveResponse.ok) {
        throw new Error("Response generated, but saving failed.");
      }

      const savedData = await saveResponse.json();
      setConversationId(savedData.conversationId);

      const conversationsResponse = await fetch(
        "http://localhost:5000/api/conversations",
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!conversationsResponse.ok) {
        throw new Error("Failed to refresh conversations");
      }

      const conversationsData = await conversationsResponse.json();
      setConversations(conversationsData);

    } catch (error) {
      console.error("Regeneration error:", error);
    } finally {
      setLoading(false);
    }
  };


  const handleStartEdit = (msg) => {
    setEditingMessageId(msg.id);
    setEditText(msg.text);
  };

  const handleEditSubmit = async () => {
    if (!editText.trim() || loading) return;
    const editedText = editText.trim();

      const messageIndex = messages.findIndex(
        (msg) => msg.id === editingMessageId
      );

      if (messageIndex === -1) return;

      const previousMessages = messages.slice(0, messageIndex);

      const updatedUserMessage = {
        ...messages[messageIndex],
        text: editedText,
        timestamp: new Date().toISOString(),
      };

      const updatedMessages = [
        ...previousMessages,
        updatedUserMessage,
      ];

      setMessages(updatedMessages);
      setMessage("");
      setEditingMessageId(null);
      setLoading(true);

      try {
        const response = await fetch("http://localhost:5000/api/chat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            messages: updatedMessages.map((msg) => ({
              role: msg.sender === "user" ? "user" : "model",
              text: msg.text,
            })),
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Something went wrong");
        }

        const botMessage = {
          id: Date.now(),
          text: data.reply,
          sender: "bot",
          timestamp: new Date().toISOString(),
        };

        const finalMessages = [...updatedMessages, botMessage];

        setMessages(finalMessages);

        const saveResponse = await fetch(
          "http://localhost:5000/api/conversations",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              messages: finalMessages.map((msg) => ({
                role: msg.sender === "user" ? "user" : "model",
                text: msg.text,
                timestamp: msg.timestamp,
              })),
              conversationId,
            }),
          }
        );

        if (!saveResponse.ok) {
          throw new Error("Response received, but saving failed.");
        }

        const savedData = await saveResponse.json();
        setConversationId(savedData.conversationId);

        const conversationsResponse = await fetch(
          "http://localhost:5000/api/conversations",
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const conversationsData = await conversationsResponse.json();
        setConversations(conversationsData);

      } catch (error) {
        console.error("Edit error:", error);
      } finally {
        setLoading(false);
      }
  };


  // Start new chat
  const handleNewChat = () => {
    setMessages([]);
    setMessage("");
    setConversationId(null);
  };

    // Show login or signup screen when user is not logged in
  if (!token) {
    return (
      <div
        className="min-h-screen relative flex items-center justify-center p-4 text-white bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/auth-bg.webp')" }}
      >
        <div className="absolute inset-0 bg-slate-950/80"></div>
        <div className="relative z-10 w-full max-w-md bg-slate-900/90 backdrop-blur-md border border-slate-700 rounded-2xl p-8 shadow-2xl">

          <div className="text-center mb-8">
            <div className="bg-blue-600 w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4">
              <Bot size={28} />
            </div>

            <h1 className="text-2xl font-bold">
              AI Assistant
            </h1>

            <p className="text-slate-400 mt-2">
              {authMode === "login"
                ? "Welcome back! Please login to continue."
                : "Create an account to get started."}
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-5">

            {authMode === "signup" && (
              <div>
                <label className="block text-sm mb-2">Name</label>
                <input
                  type="text"
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  placeholder="Enter your name"
                  required
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 outline-none focus:border-blue-500"
                />
              </div>
            )}

            <div>
              <label className="block text-sm mb-2">Email</label>
              <input
                type="email"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="Enter your email"
                required
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm mb-2">Password</label>
              <input
                type="password"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="Enter your password"
                required
                minLength={8}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 outline-none focus:border-blue-500"
              />
            </div>

            {authError && (
              <p className="text-red-400 text-sm">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg py-3 font-medium"
            >
              {authLoading
                ? "Please wait..."
                : authMode === "login"
                ? "Login"
                : "Create Account"}
            </button>

          </form>

          <p className="text-center text-sm text-slate-400 mt-6">
            {authMode === "login"
              ? "Don't have an account?"
              : "Already have an account?"}

            <button
              type="button"
              onClick={() => {
                setAuthMode(authMode === "login" ? "signup" : "login");
                setAuthError("");
              }}
              className="text-blue-400 hover:text-blue-300 ml-2"
            >
              {authMode === "login" ? "Sign up" : "Login"}
            </button>
          </p>

        </div>
      </div>
    );
  }

  return (
    <div className="h-screen overflow-hidden bg-slate-950 text-white flex">

      {/* Sidebar */}
      <aside className="w-64 h-screen bg-slate-900 p-5 hidden md:flex flex-col overflow-hidden">
        <h1 className="text-xl font-bold mb-8">
          AI Assistant
        </h1>

        <button
          onClick={handleNewChat}
          className="flex items-center gap-2 border border-slate-700 rounded-lg p-3 hover:bg-slate-800"
        >
          <Plus size={18} />
          New Chat
        </button>

          <div className="mt-8 flex-1 min-h-0 overflow-y-auto">
            <h3 className="text-sm text-slate-400 mb-4">
              Recent Conversations
            </h3>

            {conversations.length === 0 ? (
              <p className="text-sm text-slate-500">
                No conversations yet.
              </p>
            ) : (
              <div className="space-y-2">
                {conversations.map((conversation) => (
                <div
                  key={conversation._id}
                  className="flex items-center justify-between gap-2 p-3 rounded-lg hover:bg-slate-800 group"
                >
                  <div
                    onClick={() => handleLoadConversation(conversation._id)}
                    className="text-sm text-slate-300 truncate cursor-pointer flex-1"
                    title={conversation.title}
                  >
                    {conversation.title}
                  </div>

                  <button
                    onClick={() => handleDeleteConversation(conversation._id)}
                    className="text-slate-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition"
                    title="Delete conversation"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-auto pt-4 border-t border-slate-800">
            <div className="text-sm text-slate-400 mb-3 truncate">
              {user?.name || user?.email}
            </div>

            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-2 p-3 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-red-400 transition"
            >
              <LogOut size={18} />
              Logout
            </button>
          </div>

      </aside>

      {/* Main Chat Area */}
      <main className="flex-1 flex flex-col min-w-0">

        <header className="p-5 border-b border-slate-800">
          <h2 className="text-lg font-semibold">
            AI Chatbot
          </h2>
        </header>

        {/* Messages */}
        <section className="flex-1 overflow-y-auto p-6">

          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center">
              <div className="bg-slate-800 p-4 rounded-full mb-4">
                <Bot size={32} />
              </div>

              <h2 className="text-2xl font-semibold mb-2">
                How can I help you today?
              </h2>

              <p className="text-slate-400 text-center">
                Ask me anything. I'm here to help!
              </p>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-6">

              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${
                    msg.sender === "user"
                      ? "justify-end"
                      : "justify-start"
                  }`}
                >
                  {msg.sender === "bot" && (
                    <div className="bg-slate-800 p-2 rounded-full h-fit">
                      <Bot size={20} />
                    </div>
                  )}

                  <div
                    className={`p-4 rounded-xl max-w-[80%] whitespace-pre-wrap break-words ${
                      msg.sender === "user"
                        ? "bg-blue-600"
                        : "bg-slate-800"
                    }`}
                  >
                    {editingMessageId === msg.id ? (
                    <div className="w-full">
                      <textarea
                        value={editText}
                        onChange={(e) => {
                          setEditText(e.target.value);
                          e.target.style.height = "auto";
                          e.target.style.height = `${e.target.scrollHeight}px`;
                        }}
                        rows={1}
                        className="w-full bg-transparent text-white outline-none resize-none min-h-[80px] overflow-hidden"
                        autoFocus
                      />

                      <div className="flex justify-end gap-2 mt-3">
                        <button
                          onClick={() => {
                            setEditText("");
                            setEditingMessageId(null);
                          }}
                          className="px-4 py-2 text-sm rounded-full border border-slate-500 hover:bg-slate-700"
                        >
                          Cancel
                        </button>

                        <button
                          onClick={() => handleEditSubmit()}
                          className="px-4 py-2 text-sm rounded-full bg-white text-slate-900 hover:bg-slate-200"
                        >
                          Send
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="markdown-content">
                      <ReactMarkdown
                        components={{
                          pre({ children }) {
                            const codeElement = children;
                            const className = codeElement?.props?.className || "";
                            const match = /language-(\w+)/.exec(className);
                            const code = String(codeElement?.props?.children || "").replace(/\n$/, "");

                            return (
                              <div className="my-4 rounded-lg overflow-hidden border border-slate-700">
                                <div className="flex justify-between items-center bg-slate-900 px-4 py-2">
                                  <span className="text-xs text-slate-400">
                                    {match ? match[1] : "Code"}
                                  </span>

                                 <button
                                    onClick={() => handleCopyCode(code)}
                                    className="text-xs text-slate-300 hover:text-white"
                                  >
                                    {copied ? "Copied!" : "Copy"}
                                  </button>
                                </div>

                                <SyntaxHighlighter
                                  language={match ? match[1] : "text"}
                                  style={oneDark}
                                  PreTag="div"
                                  customStyle={{
                                    margin: 0,
                                    padding: "1rem",
                                    fontSize: "13px",
                                  }}
                                >
                                  {code}
                                </SyntaxHighlighter>
                              </div>
                            );
                          },
                        }}
                      >
                        {msg.text}
                      </ReactMarkdown>
                      {msg.sender === "bot" && (
                        <div className="flex items-center gap-4 mt-2">
                          <button
                            onClick={() => handleCopyResponse(msg.text)}
                            className="flex items-center gap-2 text-xs text-slate-400 hover:text-white"
                          >
                            <Copy size={14} />
                            {responseCopied ? "Copied!" : "Copy response"}
                          </button>

                          <button
                            onClick={() => handleRegenerate(messages.indexOf(msg))}
                            disabled={loading}
                            className="flex items-center gap-2 text-xs text-slate-400 hover:text-white disabled:opacity-50"
                          >
                            <RefreshCw size={14} />
                            Regenerate
                          </button>
                        </div>
                      )}

                    </div>
                    )}

                    {msg.timestamp && (
                      <div className="flex items-center justify-end gap-2 mt-2">
                        {msg.sender === "user" && (
                          <button
                            onClick={() => handleStartEdit(msg)}
                            className="text-slate-400 hover:text-white"
                            title="Edit message"
                          >
                            <Pencil size={13} />
                          </button>
                        )}

                        <span className="text-xs text-slate-300 opacity-70">
                          {new Date(msg.timestamp).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    )}
                  </div>

                  {msg.sender === "user" && (
                    <div className="bg-blue-600 p-2 rounded-full h-fit">
                      <User size={20} />
                    </div>
                  )}
                </div>
              ))}

              {/* Loading Indicator */}
              {loading && (
                <div className="flex items-center gap-3">
                  <div className="bg-slate-800 p-2 rounded-full">
                    <Bot size={20} />
                  </div>

                  <div className="bg-slate-800 p-4 rounded-xl text-slate-400">
                    Thinking...
                  </div>
                </div>
              )}

            </div>
          )}
        </section>

        {/* Message Input */}
        <div className="p-5">
          <form
            onSubmit={(e) => {
              if (editingMessageId !== null) {
                handleEditSubmit(e);
              } else {
                handleSend(e);
              }
            }}
            className="max-w-3xl mx-auto flex gap-3 bg-slate-900 border border-slate-700 rounded-xl p-3"
          >
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Ask anything..."
              disabled={loading}
              className="flex-1 bg-transparent outline-none px-2 min-w-0"
            />

            <button
              type="submit"
              disabled={loading || !message.trim()}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 p-3 rounded-lg"
            >
              <Send size={18} />
            </button>
          </form>
        </div>

      </main>
    </div>
  );
}

export default App;
