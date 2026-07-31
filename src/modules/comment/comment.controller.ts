import { Router } from "express";
import { isAuthenticated, isValid } from "../../middleware";
import commentService from "./comment.service";
import { addReaction, asyncHandler, requireUploadOrContent, successResponse } from "../../common";
import { addReactionSchema } from "../post/post.validation";
import { commentRepo } from "../../DB/models/comment/comment.repository";
import { Types } from "mongoose";
import { createCommentSchema } from "./comment.validation";
import { multerUploadFile } from "../../common/utils/multer.utils";

const router = Router();

router.post(
  "/add-reaction",
  isAuthenticated,
  isValid(addReactionSchema),
  asyncHandler(async (req, res) => {
    await addReaction(req.body, req.user._id, commentRepo);
    return successResponse({ res, message: "done" });
  })
);

router.get(
  "/:postId{/:parentId}",
  isAuthenticated,
  asyncHandler(async (req, res) => {
    const comments = await commentService.getAll(req.params);
    return successResponse({ res, message: "done", data: { comments } });
  })
);

router.patch(
  "/:id",
  isAuthenticated,
  multerUploadFile().single("attachment"),
  isValid(createCommentSchema),
  asyncHandler(async (req, res) => {
    requireUploadOrContent(req);

    const updatedComment = await commentService.update(
      req.body,
      req.user._id,
      req.params.id as string,
      req.file as Express.Multer.File
    );

    return successResponse({ res, message: "done", data: { updatedComment } });
  })
);

router.post(
  "/:postId{/:parentId}",
  isAuthenticated,
  multerUploadFile().single("attachment"),
  isValid(createCommentSchema),
  asyncHandler(async (req, res) => {
    requireUploadOrContent(req);

    const createdComment = await commentService.create(
      req.body,
      req.params,
      req.user._id,
      req.file as Express.Multer.File
    );

    return successResponse({
      res,
      status: 201,
      message: "Comment created",
      data: { createdComment },
    });
  })
);

router.delete(
  "/:id",
  isAuthenticated,
  asyncHandler(async (req, res) => {
    const deletedComment = await commentService.delete(
      new Types.ObjectId(req.params.id as string),
      req.user._id
    );

    return successResponse({ res, message: "Comment deleted", data: { deletedComment } });
  })
);

export default router;
