"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toStoredAttachment = exports.uploadFiles = exports.uploadOptionalFile = void 0;
const uploadOptionalFile = async (storage, file, ownerId) => {
    if (!file)
        return null;
    return storage.uploadFile(file, ownerId);
};
exports.uploadOptionalFile = uploadOptionalFile;
const uploadFiles = async (storage, files = [], ownerId) => {
    return Promise.all(files.map((file) => storage.uploadFile(file, ownerId)));
};
exports.uploadFiles = uploadFiles;
const toStoredAttachment = (file) => ({
    public_id: file?.public_id,
    secure_url: file?.secure_url,
});
exports.toStoredAttachment = toStoredAttachment;
