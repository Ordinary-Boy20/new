import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import http from 'http';
import { Server } from 'socket.io';
import dotenv from 'dotenv';

dotenv.config();


/* ---------------- CREATE EXPRESS APP ---------------- */
const app = express();

/* ---------------- BASIC MIDDLEWARE ---------------- */
app.use(express.json());

app.use(cors({
  origin: [
    "https://new.vercel.app",
    "https://new-jo742xizk-ordinary-boy20s-projects.vercel.app"
  ],
  methods: ["GET", "POST", "PUT"],
  credentials: true
}));

/* ---------------- ROOT ROUTE (IMPORTANT) ---------------- */
app.get("/", (req, res) => {
  res.send("PlaceReady backend is running 🚀");
});

/* ---------------- MONGODB CONNECTION ---------------- */
mongoose.connect(process.env.MONGO_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
.then(() => console.log("MongoDB connected"))
.catch(err => {
  console.error("MongoDB connection error:", err);
  process.exit(1);
});

/* ---------------- HTTP + SOCKET SERVER ---------------- */
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: [
      "https://new.vercel.app",
      "https://new-jo742xizk-ordinary-boy20s-projects.vercel.app"
    ],
    methods: ["GET", "POST"]
  },
  transports: ["websocket", "polling"]
});

/* ---------------- SCHEMAS ---------------- */

const ChatRequestSchema = new mongoose.Schema({
  senderId: String,
  senderName: String,
  receiverId: String,
  reason: { type: String, enum: ['Internship', 'Skills', 'CGPA', 'Placement'] },
  message: { type: String, maxlength: 300 },
  status: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'pending' },
  createdAt: { type: Date, default: Date.now }
});

const ChatSchema = new mongoose.Schema({
  participants: [String],
  participantNames: Map,
  lastMessage: String,
  updatedAt: { type: Date, default: Date.now }
});

const MessageSchema = new mongoose.Schema({
  chatId: mongoose.Schema.Types.ObjectId,
  senderId: String,
  text: String,
  timestamp: { type: Date, default: Date.now }
});

const ChatRequest = mongoose.model('ChatRequest', ChatRequestSchema);
const Chat = mongoose.model('Chat', ChatSchema);
const Message = mongoose.model('Message', MessageSchema);

/* ---------------- API ROUTES ---------------- */

app.post('/api/chat/request', async (req, res) => {
  try {
    const { senderId, senderName, receiverId, reason, message } = req.body;

    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

    const count = await ChatRequest.countDocuments({
      senderId,
      createdAt: { $gte: oneWeekAgo }
    });

    if (count >= 3) {
      return res.status(403).json({ message: "Weekly request limit reached." });
    }

    const request = new ChatRequest({ senderId, senderName, receiverId, reason, message });
    await request.save();

    res.status(201).json(request);
  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }
});

app.get('/api/chat/requests/:userId', async (req, res) => {
  const requests = await ChatRequest.find({
    receiverId: req.params.userId,
    status: 'pending'
  });
  res.json(requests);
});

app.put('/api/chat/request/:id', async (req, res) => {
  const { status, participantNames } = req.body;

  const request = await ChatRequest.findById(req.params.id);
  if (!request) return res.status(404).json({ error: "Request not found" });

  request.status = status;
  await request.save();

  if (status === 'accepted') {
    const chat = new Chat({
      participants: [request.senderId, request.receiverId],
      participantNames
    });
    await chat.save();
    return res.json(chat);
  }

  res.json({ message: "Request updated" });
});

app.get('/api/chats/:userId', async (req, res) => {
  const chats = await Chat.find({ participants: req.params.userId })
    .sort({ updatedAt: -1 });
  res.json(chats);
});

app.get('/api/chat/:chatId/messages', async (req, res) => {
  const messages = await Message.find({ chatId: req.params.chatId })
    .sort({ timestamp: 1 });
  res.json(messages);
});

/* ---------------- SOCKET FLOW ---------------- */

io.on('connection', (socket) => {
  socket.on('join_chat', (chatId) => {
    socket.join(chatId);
  });

  socket.on('send_message', async ({ chatId, senderId, text }) => {
    const msg = new Message({ chatId, senderId, text });
    await msg.save();

    await Chat.findByIdAndUpdate(chatId, {
      lastMessage: text,
      updatedAt: Date.now()
    });

    io.to(chatId).emit('receive_message', msg);
  });
});

/* ---------------- START SERVER ---------------- */

const PORT = process.env.PORT || 5000;
server.listen(PORT, () =>
  console.log(`Server running on port ${PORT}`)
);
