"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = require("mongoose");
const post_repository_1 = require("../../DB/models/post/post.repository");
const common_1 = require("../../common");
const comment_repository_1 = require("../../DB/models/comment/comment.repository");
const DB_1 = require("../../DB");
const fireBase_intit_1 = require("../../common/notification/fireBase/fireBase.intit");
const cloudinary_service_1 = require("../../common/cloud/cloudinary/cloudinary.service");
class CommentService {
    postRepo;
    commentRepo;
    fireBaseNotifcationProvider;
    cloudProvider;
    constructor(postRepo, commentRepo, fireBaseNotifcationProvider, cloudProvider) {
        this.postRepo = postRepo;
        this.commentRepo = commentRepo;
        this.fireBaseNotifcationProvider = fireBaseNotifcationProvider;
        this.cloudProvider = cloudProvider;
    }
    async create(createCommentDTO, params, userId, file) {
        const post = await this.getPostOrFail(params.postId);
        await this.ensureParentCommentExists(params.parentId);
        await this.notifyPostOwner(post.userId, userId);
        const uploadedFile = await (0, common_1.uploadOptionalFile)(this.cloudProvider, file, userId);
        await this.postRepo.update({ _id: params.postId }, { $inc: { commentCount: 1 } });
        return this.commentRepo.create({
            ...createCommentDTO,
            ...params,
            userId,
            attachment: (0, common_1.toStoredAttachment)(uploadedFile),
        });
    }
    async get(id) {
        return this.commentRepo.getOne({ _id: id });
    }
    async getAll(params) {
        const comments = await this.commentRepo.getAll({
            postId: params.postId,
            parentId: params.parentId,
        });
        if (comments.length === 0)
            throw new common_1.NotFoundException("No comments");
        return comments;
    }
    async update(updateCommentDTO, userId, id, file) {
        const comment = await this.commentRepo.getOne({ _id: new mongoose_1.Types.ObjectId(id), userId });
        if (!comment)
            throw new common_1.NotFoundException("comment not found");
        const uploadedFile = await (0, common_1.uploadOptionalFile)(this.cloudProvider, file, userId);
        return this.commentRepo.update({ _id: id }, {
            ...updateCommentDTO,
            attachment: (0, common_1.toStoredAttachment)(uploadedFile),
        });
    }
    async delete(id, userId) {
        const comment = await this.commentRepo.getOne({ _id: id }, {}, { populate: ["postId"] });
        if (!comment)
            throw new common_1.NotFoundException("comment not found!");
        this.ensureCanDeleteComment(comment, userId);
        if (comment.attachment?.public_id) {
            await this.cloudProvider.deleteFile(comment.attachment.public_id);
        }
        return this.commentRepo.delete({ _id: id });
    }
    async getPostOrFail(postId) {
        const post = await this.postRepo.getOne({ _id: postId });
        if (!post)
            throw new common_1.NotFoundException("Post not found");
        return post;
    }
    async ensureParentCommentExists(parentId) {
        if (!parentId)
            return;
        const parentComment = await this.commentRepo.getOne({ _id: parentId });
        if (!parentComment)
            throw new common_1.NotFoundException("Comment not found");
    }
    async notifyPostOwner(postOwnerId, commenterId) {
        const fcmTokens = await (0, DB_1.getAllSet)(`${postOwnerId.toString()}:FCM`);
        await this.fireBaseNotifcationProvider.sendAll(fcmTokens, {
            title: "New comment",
            body: `${commenterId} commented on your post`,
        });
    }
    ensureCanDeleteComment(comment, actorId) {
        const commentAuthor = comment.userId.toString();
        const postAuthor = comment.postId?.userId?.toString();
        if (actorId.toString() !== commentAuthor && actorId.toString() !== postAuthor) {
            throw new common_1.UnAuthorizedException("you are not allowed");
        }
    }
}
exports.default = new CommentService(new post_repository_1.PostRepository(), new comment_repository_1.CommentRepository(), fireBase_intit_1.fireBaseNotificationProvider, new cloudinary_service_1.CloudinaryProvider());
