const dns = require("dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);
const { MongoClient, ObjectId } = require("mongodb");
const express = require("express");
const cors = require("cors");
require("dotenv").config();
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const app = express();

app.use(cors());
app.use(express.json());

// Authentication middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.split(" ")[1];

  if (!token) {
    return res.status(401).json({
      message: "Authentication required",
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.userId = decoded.userId;

    next();
  } catch (error) {
    return res.status(403).json({
      message: "Invalid or expired token",
    });
  }
}

async function startServer() {

    // Connect to MongoDB
    const mongoClient = new MongoClient(process.env.MONGODB_URI);

    await mongoClient.connect();

    const db = mongoClient.db(process.env.DB_NAME);

    // Get conversations collection
    const conversationsCollection = db.collection("conversations");
    const usersCollection = db.collection("users");

    // Ensure each email address is unique
    await usersCollection.createIndex({ email: 1 }, { unique: true });

    console.log("MongoDB connected successfully!");


    // User signup API
    app.post("/api/auth/signup", async (req, res) => {
      try {
        const { name, email, password } = req.body;

        // Validate input
        if (!name?.trim() || !email?.trim() || !password) {
          return res.status(400).json({
            message: "All fields are required",
          });
        }

        if (password.length < 8) {
          return res.status(400).json({
            message: "Password must be at least 8 characters long",
          });
        }

        const normalizedEmail = email.trim().toLowerCase();

        // Check whether the email already exists
        const existingUser = await usersCollection.findOne({
          email: normalizedEmail,
        });

        if (existingUser) {
          return res.status(409).json({
            message: "Email is already registered",
          });
        }

        // Hash the password
        const hashedPassword = await bcrypt.hash(password, 12);

        // Save the new user
        const result = await usersCollection.insertOne({
          name: name.trim(),
          email: normalizedEmail,
          password: hashedPassword,
          createdAt: new Date(),
        });

        // Generate JWT token
        const token = jwt.sign(
          { userId: result.insertedId.toString() },
          process.env.JWT_SECRET,
          { expiresIn: "1d" }
        );

        res.status(201).json({
          message: "Account created successfully",
          token,
          user: {
            id: result.insertedId,
            name: name.trim(),
            email: normalizedEmail,
          },
        });
      } catch (error) {
        console.error("Signup error:", error);

        if (error.code === 11000) {
          return res.status(409).json({
            message: "Email is already registered",
          });
        }

        res.status(500).json({
          message: "Unable to create account",
        });
      }
    });


    // User login API
    app.post("/api/auth/login", async (req, res) => {
      try {
        const { email, password } = req.body;

        // Validate input
        if (!email?.trim() || !password) {
          return res.status(400).json({
            message: "Email and password are required",
          });
        }

        const normalizedEmail = email.trim().toLowerCase();

        // Find user by email
        const user = await usersCollection.findOne({
          email: normalizedEmail,
        });

        if (!user) {
          return res.status(401).json({
            message: "Invalid email or password",
          });
        }

        // Compare password with stored hash
        const isPasswordValid = await bcrypt.compare(
          password,
          user.password
        );

        if (!isPasswordValid) {
          return res.status(401).json({
            message: "Invalid email or password",
          });
        }

        // Generate JWT token
        const token = jwt.sign(
          { userId: user._id.toString() },
          process.env.JWT_SECRET,
          { expiresIn: "1d" }
        );

        res.status(200).json({
          message: "Login successful",
          token,
          user: {
            id: user._id,
            name: user.name,
            email: user.email,
          },
        });
      } catch (error) {
        console.error("Login error:", error);

        res.status(500).json({
          message: "Unable to login",
        });
      }
    });


    // Get all saved conversations
    app.get("/api/conversations", authenticateToken, async (req, res) => {
      try {
        const conversations = await conversationsCollection
          .find({ userId: new ObjectId(req.userId) })
          .sort({ updatedAt: -1 })
          .project({
            title: 1,
            createdAt: 1,
            updatedAt: 1,
          })
          .toArray();

        res.status(200).json(conversations);
      } catch (error) {
        console.error("Fetch conversations error:", error);

        res.status(500).json({
          message: "Failed to fetch conversations",
        });
      }
    });


    // Get a single conversation by ID
    app.get("/api/conversations/:id", authenticateToken, async (req, res) => {
      try {
        const { id } = req.params;

        if (!ObjectId.isValid(id)) {
          return res.status(400).json({
            message: "Invalid conversation ID",
          });
        }

        const conversation = await conversationsCollection.findOne({
          _id: new ObjectId(id),
          userId: new ObjectId(req.userId),
        });

        if (!conversation) {
          return res.status(404).json({
            message: "Conversation not found",
          });
        }

        res.status(200).json(conversation);
      } catch (error) {
        console.error("Fetch conversation error:", error);

        res.status(500).json({
          message: "Failed to fetch conversation",
        });
      }
    });


    // Delete a conversation
    app.delete("/api/conversations/:id", authenticateToken, async (req, res) => {
      try {
        const { id } = req.params;

        if (!ObjectId.isValid(id)) {
          return res.status(400).json({ message: "Invalid conversation ID" });
        }

        const result = await db.collection("conversations").deleteOne({
          _id: new ObjectId(id),
          userId: new ObjectId(req.userId),
        });

        if (result.deletedCount === 0) {
          return res.status(404).json({ message: "Conversation not found" });
        }

        res.json({ message: "Conversation deleted successfully" });
      } catch (error) {
        console.error("Delete conversation error:", error);
        res.status(500).json({ message: "Failed to delete conversation" });
      }
    });


    // Save or update conversation API
    app.post("/api/conversations", authenticateToken, async (req, res) => {
      try {
        const { messages, conversationId } = req.body;

        if (!Array.isArray(messages) || messages.length === 0) {
          return res.status(400).json({
            message: "Messages are required",
          });
        }

        const validMessages = messages.filter(
          (msg) =>
            ["user", "model"].includes(msg.role) &&
            typeof msg.text === "string" &&
            msg.text.trim()
        );

        if (validMessages.length === 0) {
          return res.status(400).json({
            message: "No valid messages found",
          });
        }

        const title =
          validMessages.find((msg) => msg.role === "user")?.text.slice(0, 50) ||
          "New Chat";

        // Update existing conversation
        if (conversationId) {
          if (!ObjectId.isValid(conversationId)) {
            return res.status(400).json({
              message: "Invalid conversation ID",
            });
          }

          const result = await conversationsCollection.updateOne(
            {
              _id: new ObjectId(conversationId),
              userId: new ObjectId(req.userId),
            },
            {
              $set: {
                messages: validMessages,
                title,
                updatedAt: new Date(),
              },
            }
          );

          if (result.matchedCount === 0) {
            return res.status(404).json({
              message: "Conversation not found",
            });
          }

          return res.status(200).json({
            message: "Conversation updated successfully",
            conversationId,
          });
        }

        // Create new conversation
        const result = await conversationsCollection.insertOne({
          userId: new ObjectId(req.userId),
          title,
          messages: validMessages,
          createdAt: new Date(),
          updatedAt: new Date(),
        });

        res.status(201).json({
          message: "Conversation saved successfully",
          conversationId: result.insertedId,
        });

      } catch (error) {
        console.error("Save conversation error:", error);

        res.status(500).json({
          message: "Failed to save conversation",
        });
      }
    });


    // Import Gemini SDK
    const { GoogleGenAI } = await import("@google/genai");

    // Initialize Gemini
    const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY
    });

    // Test route
    app.get("/", (req, res) => {
      res.send("AI Chatbot Backend is running!");
    });

    // Chat API
        
    app.post("/api/chat", authenticateToken, async (req, res) => {
        try {
            const { messages } = req.body;

            // Validate messages
            if (!Array.isArray(messages) || messages.length === 0) {
                return res.status(400).json({
                    error: "Please provide conversation messages"
                });
            }

            // Prepare conversation history
            const contents = messages
                .slice(-20)
                .filter(msg =>
                    ["user", "model"].includes(msg.role) &&
                    typeof msg.text === "string" &&
                    msg.text.trim()
                )
                .map(msg => ({
                    role: msg.role,
                    parts: [{ text: msg.text.trim() }]
                }));

            if (
                contents.length === 0 ||
                contents[contents.length - 1].role !== "user"
            ) {
                return res.status(400).json({
                    error: "A valid user message is required"
                });
            }

            // Send conversation to Gemini
            const response = await ai.models.generateContent({
                model: "gemini-3.5-flash-lite",
                contents: contents,
                config: {
                    systemInstruction:
                        "You are a helpful AI assistant. Give clear and friendly answers."
                }
            });

            res.json({
                reply: response.text
            });

        } catch (error) {
            console.error("Gemini API Error:", error.message);

            res.status(500).json({
                error: "Unable to generate AI response. Please try again."
            });
        }
    });


        const PORT = process.env.PORT || 5000;

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
}

startServer().catch((error) => {
    console.error("Server startup failed:", error);
});
