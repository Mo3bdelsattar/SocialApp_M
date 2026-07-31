"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const post_repository_1 = require("../../DB/models/post/post.repository");
const common_1 = require("../../common");
const cloudinary_service_1 = require("../../common/cloud/cloudinary/cloudinary.service");
class PostService {
    postRepo;
    cloudProvider;
    constructor(postRepo, cloudProvider) {
        this.postRepo = postRepo;
        this.cloudProvider = cloudProvider;
    }
    async create(createPostDTO, userId, files) {
        const attachments = await (0, common_1.uploadFiles)(this.cloudProvider, files, userId);
        return this.postRepo.create({
            ...createPostDTO,
            attachments,
            userId,
        });
    }
    async get(postId) {
        return this.getPostOrFail(postId);
    }
    async getAll(userId) {
        const posts = await this.postRepo.getAll({ userId });
        if (posts.length === 0)
            throw new common_1.NotFoundException("no posts exists");
        return posts;
    }
    async update(updatedPostDTO, postId, userId, files) {
        const post = await this.getPostOrFail(postId);
        this.ensurePostOwner(post.userId, userId, " you can't update this post");
        const attachments = await (0, common_1.uploadFiles)(this.cloudProvider, files, userId);
        return this.postRepo.update({ _id: postId }, {
            ...updatedPostDTO,
            attachments,
        });
    }
    async delete(postId, userId) {
        const post = await this.getPostOrFail(postId);
        this.ensurePostOwner(post.userId, userId, " you cant delete this post");
        await Promise.all((post.attachments ?? [])
            .filter((attachment) => Boolean(attachment.public_id))
            .map((attachment) => this.cloudProvider.deleteFile(attachment.public_id)));
        return this.postRepo.delete({ _id: postId });
    }
    async getPostOrFail(postId) {
        const post = await this.postRepo.getOne({ _id: postId });
        if (!post)
            throw new common_1.NotFoundException("Post not found");
        return post;
    }
    ensurePostOwner(ownerId, actorId, message) {
        if (ownerId.toString() !== actorId.toString()) {
            throw new common_1.UnAuthorizedException(message);
        }
    }
}
exports.default = new PostService(new post_repository_1.PostRepository(), new cloudinary_service_1.CloudinaryProvider());
