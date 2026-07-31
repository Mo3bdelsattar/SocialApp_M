import { Router } from "express";
import { isAuthenticated } from "../../middleware";
import requestService from "./request.service";
import { Types } from "mongoose";
import { asyncHandler, successResponse } from "../../common";

const router = Router();

router.post(
  "/accept/:requestId",
  isAuthenticated,
  asyncHandler(async (req, res) => {
    await requestService.acceptRequest(
      req.user._id,
      new Types.ObjectId(req.params.requestId as string)
    );

    return successResponse({ res, message: "request accepted " });
  })
);

router.post(
  "/:receiverId",
  isAuthenticated,
  asyncHandler(async (req, res) => {
    const request = await requestService.create(
      req.user._id,
      new Types.ObjectId(req.params.receiverId as string)
    );

    return successResponse({ status: 201, res, message: "done", data: { request } });
  })
);

router.delete(
  "/decline/:requestId",
  isAuthenticated,
  asyncHandler(async (req, res) => {
    await requestService.declineRequest(
      req.user._id,
      new Types.ObjectId(req.params.requestId as string)
    );

    return successResponse({ res, message: "request declined" });
  })
);

router.delete(
  "/remove/:friendId",
  isAuthenticated,
  asyncHandler(async (req, res) => {
    await requestService.removeFriend(
      req.user._id,
      new Types.ObjectId(req.params.friendId as string)
    );

    return successResponse({ res, message: "friend removed" });
  })
);

export default router;
