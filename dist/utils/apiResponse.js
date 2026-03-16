"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendValidationError = exports.sendError = exports.sendSuccess = void 0;
const sendSuccess = (res, message, data, statusCode = 200, meta) => {
    const response = { success: true, message, data, meta };
    return res.status(statusCode).json(response);
};
exports.sendSuccess = sendSuccess;
const sendError = (res, message, statusCode = 500, error) => {
    const response = { success: false, message, error };
    return res.status(statusCode).json(response);
};
exports.sendError = sendError;
const sendValidationError = (res, errors) => {
    return res.status(422).json({
        success: false,
        message: 'Validation failed',
        errors,
    });
};
exports.sendValidationError = sendValidationError;
//# sourceMappingURL=apiResponse.js.map