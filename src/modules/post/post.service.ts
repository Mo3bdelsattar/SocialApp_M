import { Types } from "mongoose";
import { PostRepository } from "../../DB/models/post/post.repository";
import { CreatePostDTO } from "./post.dto";
import { NotFoundException, UnAuthorizedException, uploadFiles } from "../../common";
import { ICloudProvider } from "../../common/cloud/cloud.interface";
import { CloudinaryProvider } from "../../common/cloud/cloudinary/cloudinary.service";

class PostService {
  constructor(
    private readonly postRepo: PostRepository,
    private readonly cloudProvider: ICloudProvider
  ) {}

  async create(createPostDTO: CreatePostDTO, userId: Types.ObjectId, files: Express.Multer.File[]) {
    const attachments = await uploadFiles(this.cloudProvider, files, userId);

    return this.postRepo.create({
      ...createPostDTO,
      attachments,
      userId,
    });
  }

  async get(postId: string) {
    return this.getPostOrFail(postId);
  }

  async getAll(userId: string) {
    const posts = await this.postRepo.getAll({ userId });

    if (posts.length === 0) throw new NotFoundException("no posts exists");
    return posts;
  }

  async update(
    updatedPostDTO: CreatePostDTO,
    postId: string,
    userId: Types.ObjectId,
    files: Express.Multer.File[]
  ) {
    const post = await this.getPostOrFail(postId);
    this.ensurePostOwner(post.userId, userId, " you can't update this post");

    const attachments = await uploadFiles(this.cloudProvider, files, userId);

    return this.postRepo.update(
      { _id: postId },
      {
        ...updatedPostDTO,
        attachments,
      }
    );
  }

  async delete(postId: string, userId: Types.ObjectId) {
    const post = await this.getPostOrFail(postId);
    this.ensurePostOwner(post.userId, userId, " you cant delete this post");

    await Promise.all(
      (post.attachments ?? [])
        .filter((attachment) => Boolean(attachment.public_id))
        .map((attachment) => this.cloudProvider.deleteFile(attachment.public_id as string))
    );

    return this.postRepo.delete({ _id: postId });
  }

  private async getPostOrFail(postId: string) {
    const post = await this.postRepo.getOne({ _id: postId });
    if (!post) throw new NotFoundException("Post not found");

    return post;
  }

  private ensurePostOwner(ownerId: Types.ObjectId, actorId: Types.ObjectId, message: string) {
    if (ownerId.toString() !== actorId.toString()) {
      throw new UnAuthorizedException(message);
    }
  }
}

export default new PostService(new PostRepository(), new CloudinaryProvider());
