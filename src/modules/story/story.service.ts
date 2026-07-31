import { Types } from "mongoose";
import { StoryRepository } from "../../DB/models/story/story.repository";
import { CreateStoryDTO } from "./story.dto";
import { NotFoundException, toStoredAttachment, uploadOptionalFile } from "../../common";
import { ICloudProvider } from "../../common/cloud/cloud.interface";
import { CloudinaryProvider } from "../../common/cloud/cloudinary/cloudinary.service";

class StoryService {
  constructor(private readonly storyRepo: StoryRepository, private readonly cloudProvider: ICloudProvider) {}

  async create(createStoryDTO: CreateStoryDTO, userId: Types.ObjectId, file: Express.Multer.File) {
    const uploadedFile = await uploadOptionalFile(this.cloudProvider, file, userId);

    return this.storyRepo.create({
      ...createStoryDTO,
      userId,
      attachment: toStoredAttachment(uploadedFile),
    });
  }

  async get(id: string, userId: Types.ObjectId) {
    return this.getStoryOwnedByUser(id, userId);
  }

  async update(id: string, userId: Types.ObjectId, createStoryDTO: CreateStoryDTO, file: Express.Multer.File) {
    const uploadedFile = await uploadOptionalFile(this.cloudProvider, file, userId);

    const story = await this.storyRepo.update(
      { _id: new Types.ObjectId(id), userId },
      {
        ...createStoryDTO,
        attachment: toStoredAttachment(uploadedFile),
      }
    );

    if (!story) throw new NotFoundException("story not found");
    return story;
  }

  async delete(id: string, userId: Types.ObjectId) {
    const story = await this.getStoryOwnedByUser(id, userId);

    if (story.attachment?.public_id) {
      await this.cloudProvider.deleteFile(story.attachment.public_id as string);
    }

    await this.storyRepo.delete({ _id: new Types.ObjectId(id), userId });
  }

  private async getStoryOwnedByUser(id: string, userId: Types.ObjectId) {
    const story = await this.storyRepo.getOne({ _id: new Types.ObjectId(id), userId });

    if (!story) throw new NotFoundException("story not found");
    return story;
  }
}

export const storyService = new StoryService(new StoryRepository(), new CloudinaryProvider());
