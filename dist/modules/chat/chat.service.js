"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const chat_repository_1 = require("../../DB/models/chat/chat.repository");
const common_1 = require("../../common");
const message_repository_1 = require("../../DB/models/message/message.repository");
class ChatService {
    chatRepo;
    messageRepo;
    constructor(chatRepo, messageRepo) {
        this.chatRepo = chatRepo;
        this.messageRepo = messageRepo;
    }
    async getChat(userId, loginUser) {
        const chat = await this.chatRepo.getOne({ participants: { $all: [userId, loginUser] } });
        if (!chat)
            throw new common_1.NotFoundException("No chat found");
        const messages = await this.getMessages(chat._id, userId, loginUser);
        return { chat, messages };
    }
    async getMessages(chatId, userId, loginUser) {
        return await this.messageRepo.getAll({ chat: chatId, $or: [{ sender: userId }, { sender: loginUser }] }, {}, { limit: 10, sort: { createdAt: -1 } });
    }
}
exports.default = new ChatService(chat_repository_1.chatRepo, message_repository_1.messageRepo);
