import type { NextFunction, Request, RequestHandler, Response } from "express";
import { BadRequestException } from "./response";

type AsyncRouteHandler = (
  req: Request,
  res: Response,
  next: NextFunction
) => Promise<unknown>;

export const asyncHandler =
  (handler: AsyncRouteHandler): RequestHandler =>
  (req, res, next) => {
    void handler(req, res, next).catch(next);
  };

export const requestHasUploadOrContent = (req: Request) => {
  const uploadedFiles = Array.isArray(req.files) ? req.files.length : req.file ? 1 : 0;
  return Boolean(req.body.content) || uploadedFiles > 0;
};

export const requireUploadOrContent = (req: Request) => {
  if (!requestHasUploadOrContent(req)) {
    throw new BadRequestException("content or attachment is required");
  }
};
