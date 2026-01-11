
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  auth, 
  db, 
  onSnapshot, 
  collection, 
  query, 
  where, 
  updateDoc, 
  doc, 
  addDoc, 
  serverTimestamp,
  orderBy
} from '../firebase';
import { Chat, ChatRequest } from '../types';

const ChatDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'chats' | 'requests'>('chats');
  const [chats, setChats] = useState<Chat[]>([]);
  const [requests, setRequests] = useState<ChatRequest[]>([]);
  const [loading, setLoading] = useState(true);
  
  const user = JSON.parse(localStorage.getItem('user_profile') || '{}');

  useEffect(() => {
    if (!auth.currentUser) {
      navigate('/login');
      return;
    }

    const uid = auth.currentUser.uid;

    // Listener for active chats
    const chatsQuery = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', uid),
      orderBy('updatedAt', 'desc')
    );

    const unsubscribeChats = onSnapshot(chatsQuery, (snapshot) => {
      const chatList = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as any[];
      setChats(chatList);
      setLoading(false);
    }, (err) => {
      console.error("Chat Listener Error:", err);
      setLoading(false);
    });

    // Listener for chat requests
    const requestsQuery = query(
      collection(db, 'chatRequests'),
      where('receiverId', '==', uid),
      where('status', '==', 'pending'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribeReqs = onSnapshot(requestsQuery, (snapshot) => {
      const reqList = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as ChatRequest[];
      setRequests(reqList);
    });

    return () => {
      unsubscribeChats();
      unsubscribeReqs();
    };
  }, [navigate]);

  const handleRequestAction = async (requestId: string, status: 'accepted' | 'rejected', requestData: ChatRequest) => {
    try {
      await updateDoc(doc(db, 'chatRequests', requestId), {
        status: status
      });

      if (status === 'accepted') {
        // Create the actual chat room
        await addDoc(collection(db, 'chats'), {
          participants: [requestData.senderId, requestData.receiverId],
          participantNames: {
            [requestData.senderId]: requestData.senderName,
            [requestData.receiverId]: user.name
          },
          lastMessage: "Request accepted. You can now chat.",
          updatedAt: serverTimestamp()
        });
        alert("Consultation started!");
      }
    } catch (err) {
      console.error("Request Action Error:", err);
      alert("Failed to update request.");
    }
  };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="w-10 h-10 border-4 border-slate-900 border-t-transparent rounded-full animate-spin"></div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 pt-20 px-8 pb-32 fade-in">
      <div className="max-w-4xl mx-auto">
        <header className="flex items-center justify-between mb-12">
          <div>
            <h1 className="text-4xl font-black text-slate-900 tracking-tight">Messages</h1>
            <p className="text-slate-500 font-medium">Private 1-to-1 professional guidance.</p>
          </div>
          
          <div className="flex bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm">
            <button 
              onClick={() => setActiveTab('chats')}
              className={`px-8 py-2 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all ${activeTab === 'chats' ? 'bg-slate-900 text-white' : 'text-slate-400 hover:text-slate-600'}`}
            >
              Active ({chats.length})
            </button>
            <button 
              onClick={() => setActiveTab('requests')}
              className={`px-8 py-2 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all ${activeTab === 'requests' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
            >
              Requests ({requests.length})
            </button>
          </div>
        </header>

        {activeTab === 'requests' ? (
          <div className="space-y-6">
            {requests.map(req => (
              <div key={req.id} className="bg-white p-8 rounded-[32px] border border-slate-100 shadow-sm flex flex-col md:flex-row gap-8 items-start">
                <div className="flex-grow">
                  <div className="flex items-center gap-3 mb-4">
                    <span className="bg-blue-50 text-blue-600 text-[10px] font-black uppercase px-3 py-1 rounded-full border border-blue-100">
                      {req.reason}
                    </span>
                    <h3 className="font-black text-slate-900">{req.senderName}</h3>
                  </div>
                  <p className="text-slate-600 text-sm leading-relaxed italic">"{req.message}"</p>
                </div>
                <div className="flex gap-2 w-full md:w-auto">
                  <button 
                    onClick={() => handleRequestAction(req.id, 'accepted', req)}
                    className="flex-1 md:flex-none bg-emerald-600 text-white font-black px-6 py-3 rounded-xl text-[10px] uppercase tracking-widest hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100"
                  >
                    Accept
                  </button>
                  <button 
                    onClick={() => handleRequestAction(req.id, 'rejected', req)}
                    className="flex-1 md:flex-none bg-white text-rose-500 border border-rose-100 font-black px-6 py-3 rounded-xl text-[10px] uppercase tracking-widest hover:bg-rose-50 transition-all"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
            {requests.length === 0 && <p className="text-center py-20 text-slate-300 font-bold">No pending requests.</p>}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {chats.map(chat => {
              // Fix: Explicitly cast otherName to string to resolve 'unknown' type errors
              const otherName = chat.participantNames 
                ? (Object.entries(chat.participantNames).find(([uid]) => uid !== user.uid)?.[1] as string || "Mentor") 
                : "Mentor";
              return (
                <div 
                  key={chat.id}
                  onClick={() => navigate(`/chat/${chat.id}`)}
                  className="bg-white p-8 rounded-[32px] border border-slate-100 shadow-sm flex items-center gap-6 cursor-pointer hover:shadow-xl transition-all group"
                >
                  <div className="w-16 h-16 bg-slate-900 rounded-2xl flex items-center justify-center text-white font-black group-hover:bg-blue-600 transition-colors">
                    {otherName.charAt(0)}
                  </div>
                  <div className="flex-grow">
                    <h3 className="text-xl font-black text-slate-900">{otherName}</h3>
                    <p className="text-slate-400 text-sm truncate max-w-xs">{chat.lastMessage || 'Start the conversation...'}</p>
                  </div>
                  <svg className="w-6 h-6 text-slate-200 group-hover:text-blue-600 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              );
            })}
            {chats.length === 0 && <p className="text-center py-20 text-slate-300 font-bold">You have no active chats.</p>}
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatDashboardPage;
