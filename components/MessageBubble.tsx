import React from 'react';
import { Message, MessageType } from '../types';
import { FileText, ImageIcon, Film, Music, Download } from './Icons';

interface MessageBubbleProps {
  message: Message;
  isMe: boolean;
}

const formatTime = (timestamp: number) => {
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const FileIcon = ({ type }: { type: string }) => {
  if (type.startsWith('image/')) return <ImageIcon size={24} className="text-purple-400" />;
  if (type.startsWith('video/')) return <Film size={24} className="text-red-400" />;
  if (type.startsWith('audio/')) return <Music size={24} className="text-yellow-400" />;
  return <FileText size={24} className="text-blue-400" />;
};

export const MessageBubble: React.FC<MessageBubbleProps> = ({ message, isMe }) => {
  const alignClass = isMe ? 'items-end' : 'items-start';
  const bubbleClass = isMe 
    ? 'bg-loop-outgoing text-white rounded-br-none' 
    : 'bg-loop-incoming text-gray-100 rounded-bl-none';

  return (
    <div className={`flex flex-col ${alignClass} mb-4 max-w-[85%] md:max-w-[70%]`}>
      <div className={`px-4 py-3 rounded-2xl shadow-sm ${bubbleClass} relative break-words`}>
        {/* Render Text */}
        {message.type === MessageType.TEXT && (
          <p className="whitespace-pre-wrap leading-relaxed">{message.text}</p>
        )}

        {/* Render File Attachment */}
        {message.attachment && (
           <div className="flex flex-col gap-2">
             {message.type === MessageType.IMAGE ? (
               <div className="rounded-lg overflow-hidden my-1">
                 <img src={message.attachment.url} alt="Attachment" className="max-w-full h-auto max-h-64 object-cover" />
               </div>
             ) : (
                <div className="flex items-center gap-3 p-3 bg-black/20 rounded-lg min-w-[200px]">
                  <FileIcon type={message.attachment.type} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{message.attachment.name}</p>
                    <p className="text-xs opacity-70">{(message.attachment.size / 1024).toFixed(1)} KB</p>
                  </div>
                  <a 
                    href={message.attachment.url} 
                    download={message.attachment.name}
                    className="p-2 hover:bg-white/10 rounded-full transition-colors"
                  >
                    <Download size={18} />
                  </a>
                </div>
             )}
             {/* If there's text with the file, show it below */}
             {message.text && <p className="mt-1">{message.text}</p>}
           </div>
        )}
        
        {/* Render Audio Message (Voice Note) */}
        {message.type === MessageType.AUDIO && message.attachment && (
           <div className="flex items-center gap-3 min-w-[200px]">
              <Music size={20} className="text-white/80" />
              <audio controls src={message.attachment.url} className="h-8 w-48 opacity-90" />
           </div>
        )}

        <div className={`text-[10px] mt-1 text-right opacity-60 flex items-center justify-end gap-1 ${isMe ? 'text-blue-100' : 'text-gray-400'}`}>
           {formatTime(message.timestamp)}
           {message.isStreaming && <span className="animate-pulse">●</span>}
        </div>
      </div>
    </div>
  );
};