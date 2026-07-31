"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isValidGQL = exports.isValid = void 0;
const common_1 = require("../common");
const formatValidationErrors = (issues) => {
    return issues.map((issue) => ({
        path: issue.path[0],
        message: issue.message,
    }));
};
const isValid = (schema) => {
    return async (req, res, next) => {
        const result = await schema.safeParseAsync(req.body);
        if (result.success === false) {
            throw new common_1.BadRequestException("error validation", formatValidationErrors(result.error.issues));
        }
        next();
    };
};
exports.isValid = isValid;
const isValidGQL = async (schema, args) => {
    const result = await schema.safeParseAsync(args);
    if (result.success === false) {
        throw new common_1.BadRequestException("error validation", formatValidationErrors(result.error.issues));
    }
};
exports.isValidGQL = isValidGQL;
