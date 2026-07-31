"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const request_repository_1 = require("../../DB/models/request/request.repository");
const common_1 = require("../../common");
const user_friend_repository_1 = require("../../DB/models/user-friend/user-friend.repository");
const user_repository_1 = require("../../DB/models/user/user.repository");
class RequestService {
    requestRepo;
    userFriendRepo;
    userRepo;
    constructor(requestRepo, userFriendRepo, userRepo) {
        this.requestRepo = requestRepo;
        this.userFriendRepo = userFriendRepo;
        this.userRepo = userRepo;
    }
    async create(senderId, receiverId) {
        this.ensureDifferentUsers(senderId, receiverId);
        await this.ensureUsersAreNotFriends(senderId, receiverId);
        await this.ensureReceiverExists(receiverId);
        await this.ensureNoPendingRequest(senderId, receiverId);
        return this.requestRepo.create({ sender: senderId, receiver: receiverId });
    }
    async getAll(userId) {
        return this.requestRepo.getAll({ $or: [{ sender: userId }, { receiver: userId }] });
    }
    async acceptRequest(userId, id) {
        const request = await this.getRequestOrFail(id, "No request found");
        if (!request.receiver.equals(userId)) {
            throw new common_1.UnAuthorizedException("you can't accept this request");
        }
        await this.requestRepo.delete({ _id: id });
        await this.userFriendRepo.create({ user: userId, friend: request.sender });
    }
    async declineRequest(userId, id) {
        const request = await this.getRequestOrFail(id, "request not found");
        if (!userId.equals(request.receiver) && !userId.equals(request.sender)) {
            throw new common_1.UnAuthorizedException("you are not authorized to cancel request");
        }
        return this.requestRepo.delete({ _id: id });
    }
    async removeFriend(userId, friendId) {
        this.ensureDifferentUsers(userId, friendId);
        const friendship = await this.findFriendship(userId, friendId);
        if (!friendship)
            throw new common_1.NotFoundException("you are not friends");
        return this.userFriendRepo.delete({ _id: friendship._id });
    }
    ensureDifferentUsers(firstId, secondId) {
        if (firstId.toString() === secondId.toString()) {
            throw new common_1.BadRequestException("senderId cant equals receiverId");
        }
    }
    async ensureUsersAreNotFriends(userId, friendId) {
        const friendship = await this.findFriendship(userId, friendId);
        if (friendship)
            throw new common_1.BadRequestException("you already friends");
    }
    async ensureReceiverExists(receiverId) {
        const receiver = await this.userRepo.getOne({ _id: receiverId });
        if (!receiver)
            throw new common_1.NotFoundException("user not found");
    }
    async ensureNoPendingRequest(senderId, receiverId) {
        const request = await this.requestRepo.getOne({
            $or: [
                { sender: senderId, receiver: receiverId },
                { sender: receiverId, receiver: senderId },
            ],
        });
        if (request)
            throw new common_1.ConflictException("Request already sent");
    }
    async getRequestOrFail(id, message) {
        const request = await this.requestRepo.getOne({ _id: id });
        if (!request)
            throw new common_1.NotFoundException(message);
        return request;
    }
    findFriendship(userId, friendId) {
        return this.userFriendRepo.getOne({
            $or: [
                { user: userId, friend: friendId },
                { user: friendId, friend: userId },
            ],
        });
    }
}
exports.default = new RequestService(new request_repository_1.RequestRepo(), new user_friend_repository_1.UserFriendRepo(), new user_repository_1.UserRepository());
