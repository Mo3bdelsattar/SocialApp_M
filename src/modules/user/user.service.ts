import { Types } from "mongoose";
import { UserRepository } from "../../DB/models/user/user.repository";
import { encrypt, NotFoundException } from "../../common";
import { UpdateUserDTO } from "./user.dto";
import { setIntoCache } from "../../DB";
import { JwtPayload } from "jsonwebtoken";
import { UserFriendRepo } from "./../../DB/models/user-friend/user-friend.repository";
import { PostRepository } from "../../DB/models/post/post.repository";
import { StoryRepository } from "../../DB/models/story/story.repository";

class UserService {
  constructor(
    private readonly userRepo: UserRepository,
    private readonly userFriendRepo: UserFriendRepo,
    private readonly postRepo: PostRepository,
    private readonly storyRepo: StoryRepository
  ) {}

  async get(userId: Types.ObjectId) {
    const user = await this.getUserOrFail(userId);
    const friends = await this.userFriendRepo.getAll(
      { $or: [{ user: userId }, { friend: userId }] },
      {},
      { populate: [{ path: "user" }, { path: "friend" }] }
    );

    return { friends, user };
  }

  async feed(userId: Types.ObjectId) {
    const visibleAuthorIds = await this.getVisibleAuthorIds(userId);

    return this.postRepo.getAll({
      userId: { $in: visibleAuthorIds },
    });
  }

  async dashboard(userId: Types.ObjectId) {
    const visibleAuthorIds = await this.getVisibleAuthorIds(userId);

    const posts = await this.postRepo.getAll(
      { userId: { $in: visibleAuthorIds } },
      {
        sort: { createdAt: -1 },
        limit: 20,
      }
    );

    const stories = await this.storyRepo.getAll({
      userId: { $in: visibleAuthorIds },
    });

    return { posts, stories };
  }

  async update(updateUserDTO: UpdateUserDTO, userId: Types.ObjectId, tokenPayload: JwtPayload) {
    await this.getUserOrFail(userId);

    if (updateUserDTO.email) {
      await setIntoCache(
        `${updateUserDTO.email}:blockedToken`,
        tokenPayload.jti as string,
        (tokenPayload.exp as number) * 1000
      );
    }

    const changes = { ...updateUserDTO };

    if (changes.phone) {
      changes.phone = encrypt(changes.phone);
    }

    return this.userRepo.update({ _id: userId }, changes);
  }

  async delete(userId: Types.ObjectId) {
    await this.getUserOrFail(userId);
    await this.userRepo.delete({ _id: userId });
  }

  private async getUserOrFail(userId: Types.ObjectId) {
    const user = await this.userRepo.getOne({ _id: new Types.ObjectId(userId) });
    if (!user) throw new NotFoundException("user not found");

    return user;
  }

  private async getVisibleAuthorIds(userId: Types.ObjectId) {
    const friends = await this.userFriendRepo.getAll({ user: userId });
    const friendIds = friends.map((friend) => friend.friend);

    return [...friendIds, userId];
  }
}

export default new UserService(
  new UserRepository(),
  new UserFriendRepo(),
  new PostRepository(),
  new StoryRepository()
);
