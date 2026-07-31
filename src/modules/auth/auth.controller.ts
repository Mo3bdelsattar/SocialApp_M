import { Router } from "express";
import { isAuthenticated, isValid } from "../../middleware";
import { changePasswordSchema, loginSchema, resetPasswordSchema, sendOtpSchema, signUpSchema, verifySchema } from "./auth.validation";
import { authService } from "./auth.service";
import { asyncHandler, successResponse } from "../../common";

const router = Router();

router.post(
  "/signup",
  isValid(signUpSchema),
  asyncHandler(async (req, res) => {
    await authService.signUp(req.body);
    return successResponse({ res, status: 201, message: "done" });
  })
);

router.post(
  "/login",
  isValid(loginSchema),
  asyncHandler(async (req, res) => {
    const { accessToken, refreshToken } = await authService.login(req.body);
    return successResponse({
      res,
      success: true,
      message: "done",
      data: { accessToken, refreshToken },
    });
  })
);

router.post(
  "/verify-account",
  isValid(verifySchema),
  asyncHandler(async (req, res) => {
    await authService.verifyAccount(req.body);
    return successResponse({ res, status: 201, message: "user created successfully" });
  })
);

router.post(
  "/send-otp",
  isValid(sendOtpSchema),
  asyncHandler(async (req, res) => {
    await authService.sendOtp(req.body.email);
    return successResponse({ res, message: "otp sent successfully" });
  })
);

router.patch(
  "/reset-password",
  isAuthenticated,
  isValid(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    await authService.resetPassword(req.body, req.user.email, req.payload);
    return successResponse({ res, message: "password updated successfully" });
  })
);

router.patch(
  "/change-password",
  isAuthenticated,
  isValid(changePasswordSchema),
  asyncHandler(async (req, res) => {
    await authService.changePassword(req.body, req.user._id, req.user.email, req.payload);
    return successResponse({ res, message: "password changed successfully" });
  })
);

router.get(
  "/refresh-token",
  asyncHandler(async (req, res) => {
    const { accessToken, refreshToken } = await authService.refreshToken(
      req.headers.authorization as string,
      req.body
    );

    return successResponse({ res, message: "done", data: { accessToken, refreshToken } });
  })
);

router.patch(
  "/log-out-from-all-devices",
  isAuthenticated,
  asyncHandler(async (req, res) => {
    await authService.logOutFromAllDevices(req.user._id);
    return successResponse({ res, message: "done" });
  })
);

router.post(
  "/log-out",
  isAuthenticated,
  asyncHandler(async (req, res) => {
    await authService.logOut(req.payload, req.user.email, req.body, req.user._id);
    return successResponse({ res, message: "done" });
  })
);

export default router;
