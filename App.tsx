import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Message, Contact, User, MessageType, Attachment } from './types';
import { getLoopChatSession, resetLoopSession } from './services/loopService';
import { MessageBubble } from './components/MessageBubble';
import { Modal } from './components/Modal';
import { 
  Menu, X, Send, Paperclip, Mic, UserPlus, Users, Settings, 
  Copy, Trash2, LogOut, StopCircle, Shield, MoreVertical
} from './components/Icons';
import { GenerateContentResponse } from "@google/genai";

// --- Mock Data & Constants ---
const INITIAL_USER_CODE = 'LOOP-' + Math.floor(1000 + Math.random() * 9000);
const LOOP_BOT_ID = 'loop-ai';

const INITIAL_CONTACTS: Contact[] = [
  {
    id: LOOP_BOT_ID,
    name: 'Loop',
    code: 'LOOP-AI',
    isGroup: false,
    isAi: true,
    avatarColor: 'bg-gradient-to-br from-indigo-500 to-purple-500',
    lastMessage: 'Welcome to Loop. I can help you connect securely.',
    lastMessageTime: Date.now()
  }
];

const INITIAL_MESSAGES: Record<string, Message[]> = {
  [LOOP_BOT_ID]: [
    {
      id: 'msg-0',
      chatId: LOOP_BOT_ID,
      senderId: LOOP_BOT_ID,
      text: "Hello. I am Loop, your privacy assistant.\n\nYou can use me to learn how to share your unique code, create groups, or send files securely. How can I assist you today?",
      timestamp: Date.now(),
      type: MessageType.TEXT
    }
  ]
};

export default function App() {
  // --- State ---
  const [user] = useState<User>({ id: 'me', code: INITIAL_USER_CODE, name: 'Me' });
  const [contacts, setContacts] = useState<Contact[]>(INITIAL_CONTACTS);
  const [activeChatId, setActiveChatId] = useState<string>(LOOP_BOT_ID);
  const [messages, setMessages] = useState<Record<string, Message[]>>(INITIAL_MESSAGES);
  const [inputText, setInputText] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false); // Mobile sidebar toggle
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);

  // Modals
  const [showAddContact, setShowAddContact] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showJoinGroup, setShowJoinGroup] = useState(false);
  const [inputCode, setInputCode] = useState('');
  const [groupName, setGroupName] = useState('');

  // Refs
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  // --- Effects ---
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, activeChatId]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
        if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);


  // --- Logic Helpers ---

  const activeContact = contacts.find(c => c.id === activeChatId);

  const addMessage = useCallback((chatId: string, message: Message) => {
    setMessages(prev => ({
      ...prev,
      [chatId]: [...(prev[chatId] || []), message]
    }));
    
    // Update last message preview in sidebar
    setContacts(prev => prev.map(c => 
      c.id === chatId 
        ? { ...c, lastMessage: message.type === MessageType.TEXT ? message.text : `Sent a ${message.type.toLowerCase()}`, lastMessageTime: message.timestamp } 
        : c
    ).sort((a, b) => (b.lastMessageTime || 0) - (a.lastMessageTime || 0)));
  }, []);

  const updateStreamingMessage = useCallback((chatId: string, messageId: string, text: string, isDone: boolean) => {
    setMessages(prev => {
        const chatMessages = prev[chatId] || [];
        const msgIndex = chatMessages.findIndex(m => m.id === messageId);
        
        if (msgIndex === -1) return prev;

        const updatedMessages = [...chatMessages];
        updatedMessages[msgIndex] = {
            ...updatedMessages[msgIndex],
            text: text,
            isStreaming: !isDone
        };

        return {
            ...prev,
            [chatId]: updatedMessages
        };
    });
  }, []);

  const handleSendMessage = async () => {
    if ((!inputText.trim() && !isRecording) || !activeChatId) return;

    const newMessage: Message = {
      id: Date.now().toString(),
      chatId: activeChatId,
      senderId: user.id,
      text: inputText,
      timestamp: Date.now(),
      type: MessageType.TEXT
    };

    addMessage(activeChatId, newMessage);
    setInputText('');
    
    // AI Response Logic
    if (activeChatId === LOOP_BOT_ID) {
      const chatSession = getLoopChatSession();
      if (chatSession) {
        try {
            // Placeholder for AI response
            const aiMsgId = (Date.now() + 1).toString();
            const placeholderAiMsg: Message = {
                id: aiMsgId,
                chatId: LOOP_BOT_ID,
                senderId: LOOP_BOT_ID,
                text: "...",
                timestamp: Date.now(),
                type: MessageType.TEXT,
                isStreaming: true
            };
            addMessage(LOOP_BOT_ID, placeholderAiMsg);

            const result = await chatSession.sendMessageStream({ message: newMessage.text });
            
            let fullText = '';
            for await (const chunk of result) {
                const c = chunk as GenerateContentResponse;
                const chunkText = c.text;
                if (chunkText) {
                    fullText += chunkText;
                    updateStreamingMessage(LOOP_BOT_ID, aiMsgId, fullText, false);
                }
            }
            updateStreamingMessage(LOOP_BOT_ID, aiMsgId, fullText, true);

        } catch (error) {
          console.error("Gemini Error:", error);
          const errorMsg: Message = {
             id: Date.now().toString(),
             chatId: LOOP_BOT_ID,
             senderId: LOOP_BOT_ID,
             text: "I'm having trouble connecting to my secure servers right now. Please try again later.",
             timestamp: Date.now(),
             type: MessageType.TEXT
          };
          addMessage(LOOP_BOT_ID, errorMsg);
        }
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeChatId) return;

    // Determine type
    let msgType = MessageType.FILE;
    if (file.type.startsWith('image/')) msgType = MessageType.IMAGE;
    else if (file.type.startsWith('video/')) msgType = MessageType.TEXT; // Simple text fallback for video if complex, but lets try generic file w/ type
    // Actually we support any type
    if (file.type.startsWith('image/')) msgType = MessageType.IMAGE;
    else if (file.type.startsWith('audio/')) msgType = MessageType.AUDIO;
    else msgType = MessageType.FILE;

    const attachment: Attachment = {
      id: Date.now().toString(),
      name: file.name,
      size: file.size,
      type: file.type,
      url: URL.createObjectURL(file)
    };

    const newMessage: Message = {
      id: Date.now().toString(),
      chatId: activeChatId,
      senderId: user.id,
      text: '', // Optional caption could go here
      timestamp: Date.now(),
      type: msgType,
      attachment
    };

    addMessage(activeChatId, newMessage);
    
    // Clear input
    if (fileInputRef.current) fileInputRef.current.value = '';
    
    // If sent to AI, AI acknowledges but says it can't process files yet (or simulates it)
    if (activeChatId === LOOP_BOT_ID) {
        setTimeout(() => {
            const reply: Message = {
                id: Date.now().toString(),
                chatId: LOOP_BOT_ID,
                senderId: LOOP_BOT_ID,
                text: "I've received your file securely. As an AI, I don't analyze personal files for privacy reasons, but I can confirm it was sent encrypted.",
                timestamp: Date.now(),
                type: MessageType.TEXT
            }
            addMessage(LOOP_BOT_ID, reply);
        }, 1000);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const audioUrl = URL.createObjectURL(audioBlob);
        
        const newMessage: Message = {
            id: Date.now().toString(),
            chatId: activeChatId,
            senderId: user.id,
            text: '',
            timestamp: Date.now(),
            type: MessageType.AUDIO,
            attachment: {
                id: Date.now().toString(),
                name: 'Voice Note',
                size: audioBlob.size,
                type: 'audio/webm',
                url: audioUrl
            }
        };
        addMessage(activeChatId, newMessage);
        
        // Stop all tracks
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      timerRef.current = window.setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);

    } catch (err) {
      console.error("Error accessing microphone:", err);
      alert("Could not access microphone. Please check permissions.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  // --- Contact Logic ---
  const handleAddContact = () => {
    if (!inputCode) return;
    if (inputCode === user.code) {
        alert("You cannot add yourself.");
        return;
    }
    
    // Simulate finding a contact
    const newContact: Contact = {
        id: `contact-${Date.now()}`,
        name: `User ${inputCode.split('-')[1] || 'Unknown'}`,
        code: inputCode,
        isGroup: false,
        isAi: false,
        avatarColor: 'bg-emerald-600',
        lastMessage: 'Connected securely.',
        lastMessageTime: Date.now()
    };
    
    setContacts(prev => [newContact, ...prev]);
    setActiveChatId(newContact.id);
    setShowAddContact(false);
    setInputCode('');
  };

  const handleCreateGroup = () => {
      if (!groupName) return;
      const groupCode = 'GROUP-' + Math.floor(1000 + Math.random() * 9000);
      const newGroup: Contact = {
          id: `group-${Date.now()}`,
          name: groupName,
          code: groupCode,
          isGroup: true,
          isAi: false,
          avatarColor: 'bg-orange-600',
          lastMessage: `Group created. Code: ${groupCode}`,
          lastMessageTime: Date.now()
      };
      setContacts(prev => [newGroup, ...prev]);
      setActiveChatId(newGroup.id);
      setShowCreateGroup(false);
      setGroupName('');
  };

  const handleJoinGroup = () => {
      if (!inputCode) return;
      const newGroup: Contact = {
          id: `group-joined-${Date.now()}`,
          name: `Group ${inputCode}`,
          code: inputCode,
          isGroup: true,
          isAi: false,
          avatarColor: 'bg-orange-600',
          lastMessage: 'You joined via code.',
          lastMessageTime: Date.now()
      };
      setContacts(prev => [newGroup, ...prev]);
      setActiveChatId(newGroup.id);
      setShowJoinGroup(false);
      setInputCode('');
  };

  const handleDeleteContact = () => {
      if (activeChatId === LOOP_BOT_ID) return; // Can't delete Loop
      if (!confirm("Are you sure you want to remove this connection? History will be lost.")) return;
      
      setContacts(prev => prev.filter(c => c.id !== activeChatId));
      setMessages(prev => {
          const newState = { ...prev };
          delete newState[activeChatId];
          return newState;
      });
      setActiveChatId(INITIAL_CONTACTS[0].id);
  };

  return (
    <div className="flex h-screen bg-loop-bg text-loop-text overflow-hidden relative">
      
      {/* Mobile Sidebar Overlay */}
      {isSidebarOpen && (
        <div 
          className="absolute inset-0 bg-black/50 z-20 md:hidden backdrop-blur-sm"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* --- SIDEBAR --- */}
      <aside className={`
        absolute md:relative z-30 w-80 h-full bg-loop-sidebar border-r border-gray-800 flex flex-col transition-transform duration-300 ease-in-out
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
      `}>
        {/* Header */}
        <div className="p-4 border-b border-gray-800 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Shield className="text-loop-accent" size={24} />
            <h1 className="text-xl font-bold tracking-tight">Loop</h1>
          </div>
          <button className="md:hidden text-gray-400" onClick={() => setIsSidebarOpen(false)}>
            <X size={24} />
          </button>
        </div>

        {/* User Code Card */}
        <div className="p-4">
          <div className="bg-loop-bg p-4 rounded-xl border border-gray-700 shadow-lg">
            <p className="text-xs text-gray-400 uppercase tracking-wider mb-1">My Loop Code</p>
            <div className="flex justify-between items-center">
              <span className="text-lg font-mono font-semibold text-loop-accent">{user.code}</span>
              <button 
                onClick={() => navigator.clipboard.writeText(user.code)}
                className="p-2 hover:bg-gray-800 rounded-lg transition-colors text-gray-400 hover:text-white"
                title="Copy Code"
              >
                <Copy size={16} />
              </button>
            </div>
            <p className="text-[10px] text-gray-500 mt-2">Share this code to connect anonymously.</p>
          </div>
        </div>

        {/* Contact List */}
        <div className="flex-1 overflow-y-auto px-2">
          <div className="space-y-1">
            {contacts.map(contact => (
              <button
                key={contact.id}
                onClick={() => {
                  setActiveChatId(contact.id);
                  setIsSidebarOpen(false);
                }}
                className={`w-full flex items-center p-3 rounded-xl transition-all ${
                  activeChatId === contact.id 
                    ? 'bg-gray-800 border border-gray-700 shadow-md' 
                    : 'hover:bg-gray-800/50 border border-transparent'
                }`}
              >
                <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm shadow-inner ${contact.avatarColor}`}>
                  {contact.isAi ? 'AI' : contact.name.substring(0, 2).toUpperCase()}
                </div>
                <div className="ml-3 text-left flex-1 min-w-0">
                  <div className="flex justify-between items-baseline">
                    <span className="font-medium truncate text-gray-200">{contact.name}</span>
                    {contact.lastMessageTime && (
                       <span className="text-[10px] text-gray-500 ml-2 whitespace-nowrap">
                         {new Date(contact.lastMessageTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                       </span>
                    )}
                  </div>
                  <p className="text-sm text-gray-500 truncate">{contact.lastMessage || 'Start a chat'}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="p-4 border-t border-gray-800 space-y-2">
          <div className="grid grid-cols-2 gap-2">
             <button 
               onClick={() => setShowAddContact(true)}
               className="flex flex-col items-center justify-center p-3 rounded-xl bg-gray-800 hover:bg-gray-700 transition-colors gap-1 group"
             >
               <UserPlus size={20} className="text-gray-400 group-hover:text-loop-accent" />
               <span className="text-xs font-medium text-gray-400 group-hover:text-white">Add Contact</span>
             </button>
             <button 
               onClick={() => setShowCreateGroup(true)}
               className="flex flex-col items-center justify-center p-3 rounded-xl bg-gray-800 hover:bg-gray-700 transition-colors gap-1 group"
             >
               <Users size={20} className="text-gray-400 group-hover:text-loop-accent" />
               <span className="text-xs font-medium text-gray-400 group-hover:text-white">New Group</span>
             </button>
          </div>
          <button 
            onClick={() => setShowJoinGroup(true)}
            className="w-full py-2 text-xs text-gray-500 hover:text-white transition-colors"
          >
            Join Existing Group
          </button>
        </div>
      </aside>

      {/* --- CHAT AREA --- */}
      <main className="flex-1 flex flex-col h-full bg-loop-bg relative">
        {/* Chat Header */}
        <header className="h-16 border-b border-gray-800 flex items-center justify-between px-4 bg-loop-bg/95 backdrop-blur z-10">
          <div className="flex items-center gap-3">
            <button 
              className="md:hidden text-gray-400 hover:text-white"
              onClick={() => setIsSidebarOpen(true)}
            >
              <Menu size={24} />
            </button>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white ${activeContact?.avatarColor}`}>
              {activeContact?.isAi ? 'AI' : activeContact?.name.substring(0, 2).toUpperCase()}
            </div>
            <div>
              <h2 className="font-semibold text-white">{activeContact?.name}</h2>
              {activeContact?.isAi ? (
                <span className="text-xs text-loop-accent flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-loop-accent animate-pulse"></span>
                    Always Secure
                </span>
              ) : (
                <span className="text-xs text-gray-500 font-mono tracking-wide">{activeContact?.code}</span>
              )}
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {!activeContact?.isAi && (
                <button 
                    onClick={handleDeleteContact}
                    className="p-2 text-gray-500 hover:text-red-400 transition-colors"
                    title="Remove Contact"
                >
                    <Trash2 size={20} />
                </button>
            )}
            <button className="p-2 text-gray-500 hover:text-white transition-colors">
              <MoreVertical size={20} />
            </button>
          </div>
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 scroll-smooth">
          {(messages[activeChatId] || []).map((msg) => (
            <div key={msg.id} className={`flex w-full ${msg.senderId === user.id ? 'justify-end' : 'justify-start'}`}>
                <MessageBubble message={msg} isMe={msg.senderId === user.id} />
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="p-4 bg-loop-bg border-t border-gray-800">
           <div className="max-w-4xl mx-auto relative flex items-end gap-2 bg-gray-800/50 p-2 rounded-2xl border border-gray-700 focus-within:border-gray-600 focus-within:bg-gray-800 transition-all">
              {/* Attachments */}
              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                onChange={handleFileUpload} 
              />
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="p-3 text-gray-400 hover:text-white hover:bg-gray-700 rounded-xl transition-colors shrink-0"
              >
                <Paperclip size={20} />
              </button>

              {/* Text Input or Recording State */}
              <div className="flex-1 min-h-[44px] flex items-center">
                 {isRecording ? (
                     <div className="flex items-center gap-3 w-full animate-pulse text-red-400 px-2">
                         <div className="w-3 h-3 rounded-full bg-red-500 animate-ping"></div>
                         <span className="font-mono text-sm">Recording {recordingTime}s...</span>
                     </div>
                 ) : (
                     <textarea
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSendMessage();
                            }
                        }}
                        placeholder="Type a message..."
                        className="w-full bg-transparent border-none focus:ring-0 text-white placeholder-gray-500 resize-none py-3 max-h-32 text-sm md:text-base scrollbar-hide"
                        rows={1}
                     />
                 )}
              </div>

              {/* Actions */}
              {isRecording ? (
                  <button 
                    onClick={stopRecording}
                    className="p-3 bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white rounded-xl transition-colors shrink-0"
                  >
                    <StopCircle size={20} fill="currentColor" />
                  </button>
              ) : (
                 <>
                    {!inputText.trim() ? (
                        <button 
                            onClick={startRecording}
                            className="p-3 text-gray-400 hover:text-white hover:bg-gray-700 rounded-xl transition-colors shrink-0"
                        >
                            <Mic size={20} />
                        </button>
                    ) : (
                        <button 
                            onClick={handleSendMessage}
                            className="p-3 bg-loop-accent text-loop-bg hover:brightness-110 rounded-xl transition-colors shrink-0"
                        >
                            <Send size={20} fill="currentColor" />
                        </button>
                    )}
                 </>
              )}
           </div>
           <p className="text-center text-[10px] text-gray-600 mt-2">
             End-to-end simulated encryption. Messages are private.
           </p>
        </div>
      </main>

      {/* --- MODALS --- */}
      
      {/* Add Contact */}
      <Modal isOpen={showAddContact} onClose={() => setShowAddContact(false)} title="Add New Contact">
         <div className="space-y-4">
            <p className="text-sm text-gray-400">Enter the unique Loop Code of the person you want to connect with.</p>
            <input 
              type="text" 
              placeholder="e.g. LOOP-5521"
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value.toUpperCase())}
              className="w-full bg-gray-900 border border-gray-700 rounded-lg p-3 text-white focus:border-loop-accent focus:ring-1 focus:ring-loop-accent outline-none font-mono"
            />
            <button 
              onClick={handleAddContact}
              className="w-full bg-loop-accent text-loop-bg font-semibold py-3 rounded-lg hover:brightness-110 transition-all"
            >
                Connect
            </button>
         </div>
      </Modal>

      {/* Create Group */}
      <Modal isOpen={showCreateGroup} onClose={() => setShowCreateGroup(false)} title="Create Group Chat">
         <div className="space-y-4">
            <p className="text-sm text-gray-400">Give your group a name. You will receive a Group Code to share with others.</p>
            <input 
              type="text" 
              placeholder="Group Name"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              className="w-full bg-gray-900 border border-gray-700 rounded-lg p-3 text-white focus:border-loop-accent focus:ring-1 focus:ring-loop-accent outline-none"
            />
            <button 
              onClick={handleCreateGroup}
              className="w-full bg-loop-accent text-loop-bg font-semibold py-3 rounded-lg hover:brightness-110 transition-all"
            >
                Create Group
            </button>
         </div>
      </Modal>

      {/* Join Group */}
      <Modal isOpen={showJoinGroup} onClose={() => setShowJoinGroup(false)} title="Join Group">
         <div className="space-y-4">
            <p className="text-sm text-gray-400">Enter the Group Code to join an existing group chat.</p>
            <input 
              type="text" 
              placeholder="e.g. GROUP-9821"
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value.toUpperCase())}
              className="w-full bg-gray-900 border border-gray-700 rounded-lg p-3 text-white focus:border-loop-accent focus:ring-1 focus:ring-loop-accent outline-none font-mono"
            />
            <button 
              onClick={handleJoinGroup}
              className="w-full bg-loop-accent text-loop-bg font-semibold py-3 rounded-lg hover:brightness-110 transition-all"
            >
                Join Group
            </button>
         </div>
      </Modal>

    </div>
  );
}