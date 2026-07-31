"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = require("mongoose");
const user_repository_1 = require("../../DB/models/user/user.repository");
const common_1 = require("../../common");
const DB_1 = require("../../DB");
const user_friend_repository_1 = require("./../../DB/models/user-friend/user-friend.repository");
const post_repository_1 = require("../../DB/models/post/post.repository");
const story_repository_1 = require("../../DB/models/story/story.repository");
class UserService {
    userRepo;
    userFriendRepo;
    postRepo;
    storyRepo;
    constructor(userRepo, userFriendRepo, postRepo, storyRepo) {
        this.userRepo = userRepo;
        this.userFriendRepo = userFriendRepo;
        this.postRepo = postRepo;
        this.storyRepo = storyRepo;
    }
    async get(userId) {
        const user = await this.getUserOrFail(userId);
        const friends = await this.userFriendRepo.getAll({ $or: [{ user: userId }, { friend: userId }] }, {}, { populate: [{ path: "user" }, { path: "friend" }] });
        return { friends, user };
    }
    async feed(userId) {
        const visibleAuthorIds = await this.getVisibleAuthorIds(userId);
        return this.postRepo.getAll({
            userId: { $in: visibleAuthorIds },
        });
    }
    async dashboard(userId) {
        const visibleAuthorIds = await this.getVisibleAuthorIds(userId);
        const posts = await this.postRepo.getAll({ userId: { $in: visibleAuthorIds } }, {
            sort: { createdAt: -1 },
            limit: 20,
        });
        const stories = await this.storyRepo.getAll({
            userId: { $in: visibleAuthorIds },
        });
        return { posts, stories };
    }
    async update(updateUserDTO, userId, tokenPayload) {
        await this.getUserOrFail(userId);
        if (updateUserDTO.email) {
            await (0, DB_1.setIntoCache)(`${updateUserDTO.email}:blockedToken`, tokenPayload.jti, tokenPayload.exp * 1000);
        }
        const changes = { ...updateUserDTO };
        if (changes.phone) {
            changes.phone = (0, common_1.encrypt)(changes.phone);
        }
        return this.userRepo.update({ _id: userId }, changes);
    }
    async delete(userId) {
        await this.getUserOrFail(userId);
        await this.userRepo.delete({ _id: userId });
    }
    async getUserOrFail(userId) {
        const user = await this.userRepo.getOne({ _id: new mongoose_1.Types.ObjectId(userId) });
        if (!user)
            throw new common_1.NotFoundException("user not found");
        return user;
    }
    async getVisibleAuthorIds(userId) {
        const friends = await this.userFriendRepo.getAll({ user: userId });
        const friendIds = friends.map((friend) => friend.friend);
        return [...friendIds, userId];
    }
}
exports.default = new UserService(new user_repository_1.UserRepository(), new user_friend_repository_1.UserFriendRepo(), new post_repository_1.PostRepository(), new story_repository_1.StoryRepository());
