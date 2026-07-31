import { Types } from "mongoose";
import { CreateCommentDTO } from "./comment.dto";
import { PostRepository } from "../../DB/models/post/post.repository";
import { NotFoundException, toStoredAttachment, UnAuthorizedException, uploadOptionalFile } from "../../common";
import { CommentRepository } from "../../DB/models/comment/comment.repository";
import { FireBaseNotificationProvider } from "../../common/notification/fireBase/fireBase.service";
import { getAllSet } from "../../DB";
import { fireBaseNotificationProvider } from "../../common/notification/fireBase/fireBase.intit";
import { ICloudProvider } from "../../common/cloud/cloud.interface";
import { CloudinaryProvider } from "../../common/cloud/cloudinary/cloudinary.service";

class CommentService {
  constructor(
    private readonly postRepo: PostRepository,
    private readonly commentRepo: CommentRepository,
    private readonly fireBaseNotifcationProvider: FireBaseNotificationProvider,
    private readonly cloudProvider: ICloudProvider
  ) {}

  async create(
    createCommentDTO: CreateCommentDTO,
    params: any,
    userId: Types.ObjectId,
    file: Express.Multer.File
  ) {
    const post = await this.getPostOrFail(params.postId);
    await this.ensureParentCommentExists(params.parentId);
    await this.notifyPostOwner(post.userId, userId);

    const uploadedFile = await uploadOptionalFile(this.cloudProvider, file, userId);

    await this.postRepo.update({ _id: params.postId }, { $inc: { commentCount: 1 } });

    return this.commentRepo.create({
      ...createCommentDTO,
      ...params,
      userId,
      attachment: toStoredAttachment(uploadedFile),
    });
  }

  async get(id: Types.ObjectId) {
    return this.commentRepo.getOne({ _id: id });
  }

  async getAll(params: any) {
    const comments = await this.commentRepo.getAll({
      postId: params.postId,
      parentId: params.parentId,
    });

    if (comments.length === 0) throw new NotFoundException("No comments");
    return comments;
  }

  async update(
    updateCommentDTO: CreateCommentDTO,
    userId: Types.ObjectId,
    id: string,
    file: Express.Multer.File
  ) {
    const comment = await this.commentRepo.getOne({ _id: new Types.ObjectId(id), userId });

    if (!comment) throw new NotFoundException("comment not found");

    const uploadedFile = await uploadOptionalFile(this.cloudProvider, file, userId);

    return this.commentRepo.update(
      { _id: id },
      {
        ...updateCommentDTO,
        attachment: toStoredAttachment(uploadedFile),
      }
    );
  }

  async delete(id: Types.ObjectId, userId: Types.ObjectId) {
    const comment = await this.commentRepo.getOne({ _id: id }, {}, { populate: ["postId"] });

    if (!comment) throw new NotFoundException("comment not found!");

    this.ensureCanDeleteComment(comment, userId);

    if (comment.attachment?.public_id) {
      await this.cloudProvider.deleteFile(comment.attachment.public_id as string);
    }

    return this.commentRepo.delete({ _id: id });
  }

  private async getPostOrFail(postId: string) {
    const post = await this.postRepo.getOne({ _id: postId });
    if (!post) throw new NotFoundException("Post not found");

    return post;
  }

  private async ensureParentCommentExists(parentId?: string) {
    if (!parentId) return;

    const parentComment = await this.commentRepo.getOne({ _id: parentId });
    if (!parentComment) throw new NotFoundException("Comment not found");
  }

  private async notifyPostOwner(postOwnerId: Types.ObjectId, commenterId: Types.ObjectId) {
    const fcmTokens = await getAllSet(`${postOwnerId.toString()}:FCM`);

    await this.fireBaseNotifcationProvider.sendAll(fcmTokens, {
      title: "New comment",
      body: `${commenterId} commented on your post`,
    });
  }

  private ensureCanDeleteComment(comment: any, actorId: Types.ObjectId) {
    const commentAuthor = comment.userId.toString();
    const postAuthor = comment.postId?.userId?.toString();

    if (actorId.toString() !== commentAuthor && actorId.toString() !== postAuthor) {
      throw new UnAuthorizedException("you are not allowed");
    }
  }
}

export default new CommentService(
  new PostRepository(),
  new CommentRepository(),
  fireBaseNotificationProvider,
  new CloudinaryProvider()
);
