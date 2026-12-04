# AI Chatbot

An AI-powered chatbot built using React, Node.js, Express.js, MongoDB, and Google Gemini API. It provides an interactive chat experience with secure user authentication, conversation management, and AI-generated responses.

## Features

### Authentication
- User registration with name, email, and password
- Secure password hashing using bcrypt
- JWT-based authentication
- Login and logout functionality
- Protected API routes
- User-specific conversation history

### AI Chat
- Generate AI responses using Google Gemini API
- Send and receive messages in real time
- Regenerate AI responses
- Edit previous user messages and regenerate responses
- Maintain conversation history

### Conversation Management
- Create new conversations
- Automatically save conversations to MongoDB
- View recent conversations in the sidebar
- Load previous conversations
- Delete conversations
- Conversations remain available after logging out and logging back in

### Message Formatting
- Markdown support for AI responses
- Proper formatting for headings, paragraphs, and bullet points
- Syntax highlighting for code blocks
- Copy code snippets
- Copy AI responses with confirmation feedback

### User Interface
- Clean and responsive chat interface
- Sidebar for conversation history
- Custom login and signup screens
- Background image on authentication screens
- User information displayed in the sidebar
- Logout option

## Tech Stack

- **Frontend:** React, Vite, Tailwind CSS
- **Backend:** Node.js, Express.js
- **Database:** MongoDB
- **AI Integration:** Google Gemini API
- **Authentication:** JWT, bcrypt
- **Libraries:** React Markdown, Lucide React

## Database

The project uses MongoDB with two main collections:

- **users:** Stores user account information, including hashed passwords.
- **conversations:** Stores user conversations and chat messages.

## Security

- Passwords are hashed before being stored.
- JWT authentication protects private API endpoints.
- Users can access only their own conversations.
- Sensitive credentials are stored in environment variables.

## Author

**Subitha V S**

- GitHub: https://github.com/subitha990527
- LinkedIn: https://linkedin.com/in/subitha-v-s/
- Portfolio: https://subitha-vs.vercel.app/
