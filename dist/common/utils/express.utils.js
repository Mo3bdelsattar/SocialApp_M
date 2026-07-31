"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireUploadOrContent = exports.requestHasUploadOrContent = exports.asyncHandler = void 0;
const response_1 = require("./response");
const asyncHandler = (handler) => (req, res, next) => {
    void handler(req, res, next).catch(next);
};
exports.asyncHandler = asyncHandler;
const requestHasUploadOrContent = (req) => {
    const uploadedFiles = Array.isArray(req.files) ? req.files.length : req.file ? 1 : 0;
    return Boolean(req.body.content) || uploadedFiles > 0;
};
exports.requestHasUploadOrContent = requestHasUploadOrContent;
const requireUploadOrContent = (req) => {
    if (!(0, exports.requestHasUploadOrContent)(req)) {
        throw new response_1.BadRequestException("content or attachment is required");
    }
};
exports.requireUploadOrContent = requireUploadOrContent;
