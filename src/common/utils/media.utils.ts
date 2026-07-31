import { Types } from "mongoose";
import type { ICloudProvider, UploadResult } from "../cloud/cloud.interface";

export const uploadOptionalFile = async (
  storage: ICloudProvider,
  file: Express.Multer.File | undefined,
  ownerId: Types.ObjectId
): Promise<UploadResult | null> => {
  if (!file) return null;
  return storage.uploadFile(file, ownerId);
};

export const uploadFiles = async (
  storage: ICloudProvider,
  files: Express.Multer.File[] = [],
  ownerId: Types.ObjectId
): Promise<UploadResult[]> => {
  return Promise.all(files.map((file) => storage.uploadFile(file, ownerId)));
};

export const toStoredAttachment = (file: UploadResult | null) => ({
  public_id: file?.public_id as string,
  secure_url: file?.secure_url as string,
});
