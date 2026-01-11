
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  auth, 
  db, 
  onSnapshot, 
  collection, 
  query, 
  where, 
  addDoc, 
  serverTimestamp, 
  orderBy, 
  doc, 
  getDoc,
  updateDoc
} from '../firebase';
import { ChatMessage } from '../types';

const ChatPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const scrollRef = useRef<HTMLDivElement>(null);
  
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInfo, setChatInfo] = useState<any>(null);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  
  const user = JSON.parse(localStorage.getItem('user_profile') || '{}');

  useEffect(() => {
    if (!auth.currentUser || !id) {
      navigate('/login');
      return;
    }

    // Load Chat Metadata
    const fetchChatInfo = async () => {
      const chatDoc = await getDoc(doc(db, 'chats', id));
      if (chatDoc.exists()) {
        const data = chatDoc.data() as any;
        if (!data.participants.includes(auth.currentUser?.uid)) {
          alert("Unauthorized access");
          navigate('/chats');
          return;
        }
        setChatInfo(data);
      } else {
        navigate('/chats');
      }
    };
    fetchChatInfo();

    // Listener for messages
    const q = query(
      collection(db, 'messages'),
      where('chatId', '==', id),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        timestamp: doc.data().createdAt ? new Date(doc.data().createdAt.toDate()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '...'
      })) as any[];
      setMessages(msgs);
      setLoading(false);
      setTimeout(() => scrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    });

    return () => unsubscribe();
  }, [id, navigate]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !auth.currentUser || !id) return;

    const text = inputText;
    setInputText('');

    try {
      await addDoc(collection(db, 'messages'), {
        chatId: id,
        senderId: auth.currentUser.uid,
        text: text,
        createdAt: serverTimestamp()
      });

      await updateDoc(doc(db, 'chats', id), {
        lastMessage: text,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      console.error("Message Send Error:", err);
    }
  };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-white">
      <div className="w-10 h-10 border-4 border-slate-900 border-t-transparent rounded-full animate-spin"></div>
    </div>
  );

  // Fix: Explicitly cast otherName to string to resolve 'unknown' type errors
  const otherName = chatInfo?.participantNames 
    ? (Object.entries(chatInfo.participantNames).find(([uid]) => uid !== auth.currentUser?.uid)?.[1] as string || "Mentor") 
    : "Mentor";

  return (
    <div className="min-h-screen bg-[#f3f7fb] flex flex-col">
      {/* Chat Header */}
      <div className="bg-white border-b border-slate-100 px-10 py-6 sticky top-[73px] z-40 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/chats')} className="text-slate-400 hover:text-slate-900 transition-colors">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M15 19l-7-7 7-7"/></svg>
          </button>
          <div className="w-12 h-12 bg-slate-900 rounded-2xl flex items-center justify-center text-white font-black text-xl">
            {otherName.charAt(0)}
          </div>
          <div>
            <h2 className="font-black text-slate-900 leading-none mb-1">{otherName}</h2>
            <div className="flex items-center gap-1.5">
               <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
               <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Active Consultation</span>
            </div>
          </div>
        </div>
      </div>

      {/* Messages Feed */}
      <div className="flex-grow p-10 space-y-6 overflow-y-auto max-w-4xl mx-auto w-full">
        {messages.map((msg) => {
          const isMe = msg.senderId === auth.currentUser?.uid;
          return (
            <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] p-6 rounded-[32px] ${isMe ? 'bg-slate-900 text-white rounded-tr-none' : 'bg-white text-slate-900 rounded-tl-none border border-slate-100 shadow-sm'}`}>
                <p className="font-medium text-sm leading-relaxed">{msg.text}</p>
                <p className={`text-[9px] font-black uppercase tracking-widest mt-2 ${isMe ? 'text-white/40' : 'text-slate-300'}`}>
                  {msg.timestamp}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={scrollRef} />
      </div>

      {/* Input Area */}
      <div className="bg-white border-t border-slate-100 p-8">
        <form onSubmit={handleSendMessage} className="max-w-4xl mx-auto flex gap-4">
          <input 
            type="text" 
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Type your message..."
            className="flex-grow bg-slate-50 border-2 border-slate-50 rounded-2xl px-8 py-4 font-bold text-slate-900 outline-none focus:border-blue-600 focus:bg-white transition-all"
          />
          <button 
            type="submit"
            className="bg-slate-900 text-white px-10 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-blue-600 transition-all shadow-xl active:scale-95"
          >
            Send
          </button>
        </form>
      </div>
    </div>
  );
};

export default ChatPage;
