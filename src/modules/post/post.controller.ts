import { Router } from "express";
import { isAuthenticated, isValid } from "../../middleware";
import { addReaction, asyncHandler, requireUploadOrContent, successResponse } from "../../common";
import { addReactionSchema, createPostSchema } from "./post.validation";
import postService from "./post.service";
import { postRepo } from "../../DB/models/post/post.repository";
import { multerUploadFile } from "../../common/utils/multer.utils";

const router = Router();

router.post(
  "/",
  isAuthenticated,
  multerUploadFile().array("attachments"),
  isValid(createPostSchema),
  asyncHandler(async (req, res) => {
    requireUploadOrContent(req);

    const post = await postService.create(
      req.body,
      req.user._id,
      req.files as Express.Multer.File[]
    );

    return successResponse({
      res,
      status: 201,
      message: "post created successfully",
      data: post,
    });
  })
);

router.post(
  "/add-reaction",
  isAuthenticated,
  isValid(addReactionSchema),
  asyncHandler(async (req, res) => {
    await addReaction(req.body, req.user._id, postRepo);
    return successResponse({ res, message: "done" });
  })
);

router.get(
  "/posts/:userId",
  isAuthenticated,
  asyncHandler(async (req, res) => {
    const posts = await postService.getAll(req.params.userId as string);
    return successResponse({ res, message: "done", data: posts });
  })
);

router.get(
  "/:postId",
  isAuthenticated,
  asyncHandler(async (req, res) => {
    const post = await postService.get(req.params.postId as string);
    return successResponse({ res, message: "done", data: post });
  })
);

router.patch(
  "/:postId",
  isAuthenticated,
  multerUploadFile().array("attachments"),
  isValid(createPostSchema),
  asyncHandler(async (req, res) => {
    requireUploadOrContent(req);

    const post = await postService.update(
      req.body,
      req.params.postId as string,
      req.user._id,
      req.files as Express.Multer.File[]
    );

    return successResponse({ res, message: "done", data: post });
  })
);

router.delete(
  "/:postId",
  isAuthenticated,
  asyncHandler(async (req, res) => {
    await postService.delete(req.params.postId as string, req.user._id);
    return successResponse({ res, message: "Post deleted" });
  })
);

export default router;
