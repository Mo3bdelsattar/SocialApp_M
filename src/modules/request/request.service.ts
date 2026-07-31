import { Types } from "mongoose";
import { RequestRepo } from "../../DB/models/request/request.repository";
import { BadRequestException, ConflictException, NotFoundException, UnAuthorizedException } from "../../common";
import { UserFriendRepo } from "../../DB/models/user-friend/user-friend.repository";
import { UserRepository } from "../../DB/models/user/user.repository";

class RequestService {
  constructor(
    private readonly requestRepo: RequestRepo,
    private readonly userFriendRepo: UserFriendRepo,
    private readonly userRepo: UserRepository
  ) {}

  async create(senderId: Types.ObjectId, receiverId: Types.ObjectId) {
    this.ensureDifferentUsers(senderId, receiverId);
    await this.ensureUsersAreNotFriends(senderId, receiverId);
    await this.ensureReceiverExists(receiverId);
    await this.ensureNoPendingRequest(senderId, receiverId);

    return this.requestRepo.create({ sender: senderId, receiver: receiverId });
  }

  async getAll(userId: Types.ObjectId) {
    return this.requestRepo.getAll({ $or: [{ sender: userId }, { receiver: userId }] });
  }

  async acceptRequest(userId: Types.ObjectId, id: Types.ObjectId) {
    const request = await this.getRequestOrFail(id, "No request found");

    if (!request.receiver.equals(userId)) {
      throw new UnAuthorizedException("you can't accept this request");
    }

    await this.requestRepo.delete({ _id: id });
    await this.userFriendRepo.create({ user: userId, friend: request.sender });
  }

  async declineRequest(userId: Types.ObjectId, id: Types.ObjectId) {
    const request = await this.getRequestOrFail(id, "request not found");

    if (!userId.equals(request.receiver) && !userId.equals(request.sender)) {
      throw new UnAuthorizedException("you are not authorized to cancel request");
    }

    return this.requestRepo.delete({ _id: id });
  }

  async removeFriend(userId: Types.ObjectId, friendId: Types.ObjectId) {
    this.ensureDifferentUsers(userId, friendId);

    const friendship = await this.findFriendship(userId, friendId);

    if (!friendship) throw new NotFoundException("you are not friends");

    return this.userFriendRepo.delete({ _id: friendship._id });
  }

  private ensureDifferentUsers(firstId: Types.ObjectId, secondId: Types.ObjectId) {
    if (firstId.toString() === secondId.toString()) {
      throw new BadRequestException("senderId cant equals receiverId");
    }
  }

  private async ensureUsersAreNotFriends(userId: Types.ObjectId, friendId: Types.ObjectId) {
    const friendship = await this.findFriendship(userId, friendId);
    if (friendship) throw new BadRequestException("you already friends");
  }

  private async ensureReceiverExists(receiverId: Types.ObjectId) {
    const receiver = await this.userRepo.getOne({ _id: receiverId });
    if (!receiver) throw new NotFoundException("user not found");
  }

  private async ensureNoPendingRequest(senderId: Types.ObjectId, receiverId: Types.ObjectId) {
    const request = await this.requestRepo.getOne({
      $or: [
        { sender: senderId, receiver: receiverId },
        { sender: receiverId, receiver: senderId },
      ],
    });

    if (request) throw new ConflictException("Request already sent");
  }

  private async getRequestOrFail(id: Types.ObjectId, message: string) {
    const request = await this.requestRepo.getOne({ _id: id });
    if (!request) throw new NotFoundException(message);

    return request;
  }

  private findFriendship(userId: Types.ObjectId, friendId: Types.ObjectId) {
    return this.userFriendRepo.getOne({
      $or: [
        { user: userId, friend: friendId },
        { user: friendId, friend: userId },
      ],
    });
  }
}

export default new RequestService(new RequestRepo(), new UserFriendRepo(), new UserRepository());
