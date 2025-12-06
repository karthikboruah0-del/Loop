export enum MessageType {
  TEXT = 'TEXT',
  IMAGE = 'IMAGE',
  FILE = 'FILE',
  AUDIO = 'AUDIO'
}

export interface Attachment {
  id: string;
  name: string;
  url: string; // Blob URL or base64
  size: number;
  type: string; // MIME type
}

export interface Message {
  id: string;
  chatId: string;
  senderId: string; // 'me' or contactId
  text: string;
  timestamp: number;
  type: MessageType;
  attachment?: Attachment;
  isStreaming?: boolean; // For AI streaming responses
}

export interface Contact {
  id: string;
  name: string;
  code: string; // The unique Loop Code
  isGroup: boolean;
  isAi: boolean;
  avatarColor: string;
  lastMessage?: string;
  lastMessageTime?: number;
}

export interface User {
  id: string;
  code: string;
  name: string;
}

export interface ChatSession {
  id: string;
  contactId: string;
}
