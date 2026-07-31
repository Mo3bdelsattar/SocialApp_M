import { NextFunction, Request, Response } from "express";
import { ZodObject } from "zod";
import { BadRequestException } from "../common";

const formatValidationErrors = (issues: { path: any[]; message: string }[]) => {
  return issues.map((issue) => ({
    path: issue.path[0] as string,
    message: issue.message,
  }));
};

export const isValid = (schema: ZodObject) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    const result = await schema.safeParseAsync(req.body);

    if (result.success === false) {
      throw new BadRequestException("error validation", formatValidationErrors(result.error.issues));
    }

    next();
  };
};

export const isValidGQL = async (schema: ZodObject, args: any) => {
  const result = await schema.safeParseAsync(args);

  if (result.success === false) {
    throw new BadRequestException("error validation", formatValidationErrors(result.error.issues));
  }
};
