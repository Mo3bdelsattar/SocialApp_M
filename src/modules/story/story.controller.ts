import { Router } from "express";
import { isAuthenticated, isValid } from "../../middleware";
import { createStorySchema } from "./story.validation";
import { storyService } from "./story.service";
import { addReaction, asyncHandler, requireUploadOrContent, successResponse } from "../../common";
import { addReactionSchema } from "../post/post.validation";
import { storyRepo } from "../../DB/models/story/story.repository";
import { multerUploadFile } from "../../common/utils/multer.utils";

const router = Router();

router.post(
  "/",
  isAuthenticated,
  multerUploadFile().single("attachment"),
  isValid(createStorySchema),
  asyncHandler(async (req, res) => {
    requireUploadOrContent(req);

    const createdStory = await storyService.create(
      req.body,
      req.user._id,
      req.file as Express.Multer.File
    );

    return successResponse({ res, status: 201, message: "done", data: { createdStory } });
  })
);

router.post(
  "/add-reaction",
  isAuthenticated,
  isValid(addReactionSchema),
  asyncHandler(async (req, res) => {
    await addReaction(req.body, req.user._id, storyRepo);
    return successResponse({ res, status: 201, message: "done" });
  })
);

router.get(
  "/:id",
  isAuthenticated,
  asyncHandler(async (req, res) => {
    const story = await storyService.get(req.params.id as string, req.user._id);
    return successResponse({ res, message: "done", data: { story } });
  })
);

router.patch(
  "/:id",
  isAuthenticated,
  multerUploadFile().single("attachment"),
  isValid(createStorySchema),
  asyncHandler(async (req, res) => {
    requireUploadOrContent(req);

    const updatedStory = await storyService.update(
      req.params.id as string,
      req.user._id,
      req.body,
      req.file as Express.Multer.File
    );

    return successResponse({ res, message: "done", data: { updatedStory } });
  })
);

router.delete(
  "/:id",
  isAuthenticated,
  asyncHandler(async (req, res) => {
    await storyService.delete(req.params.id as string, req.user._id);
    return successResponse({ res, message: "done" });
  })
);

export default router;
