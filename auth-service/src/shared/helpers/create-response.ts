import type { ErrorResponse, SuccessResponse } from "@/contracts/common/response.contract.js";

export function successResponse<T>(
  data: T
): SuccessResponse<T> {
  return {
    success: true,
    data,
  };
}

export function errorResponse(
  statusCode: number, 
  code: string, 
  message: string
): ErrorResponse {
  return {
    success: false,
    error: {
      statusCode,
      code,
      message,
    },
  };
}
