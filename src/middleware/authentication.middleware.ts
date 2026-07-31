import { NextFunction, Request, Response } from "express";
import { UserRepository } from "../DB/models/user/user.repository";
import { BadRequestException, NotFoundException, verifyToken } from "../common";
import { JwtPayload, verify } from "jsonwebtoken";
import { getFromCache } from "../DB";
import { ACCESS_TOKEN_SECRET } from "../config";

const userRepo = new UserRepository();

const ensureTokenIsFresh = (issuedAt: number | undefined, credentialsUpdatedAt: Date) => {
  if (!issuedAt) {
    throw new BadRequestException("Invalid token: missing iat");
  }

  if (new Date(credentialsUpdatedAt).getTime() > issuedAt * 1000) {
    throw new BadRequestException("invalid token");
  }
};

export const isAuthenticated = async (req: Request, res: Response, next: NextFunction) => {
  const { authorization } = req.headers;
  const payLoad = verifyToken(authorization as string, ACCESS_TOKEN_SECRET) as JwtPayload;
  const user = await userRepo.getOne({ _id: payLoad.sub });

  if (!user) throw new NotFoundException("user not found");

  ensureTokenIsFresh(payLoad.iat, user.credentialsUpdatedAt);

  const tokenExist = await getFromCache(`${user.email}:blockedToken`);

  if (tokenExist) throw new BadRequestException("invalid Token!");

  req.user = user;
  req.payload = payLoad;

  next();
};

export const isAuthGQL = async (context: any) => {
  const authorization = context?.headers?.authorization;

  if (!authorization) {
    throw new BadRequestException("Authorization header is required");
  }

  const token = authorization.split(" ")[1];

  if (!token) throw new BadRequestException("Token is required");

  const payload = verify(token, ACCESS_TOKEN_SECRET);

  context.payLoad = payload;

  return;
};
