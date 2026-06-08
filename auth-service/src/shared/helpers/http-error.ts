export function httpError(
  message: string,
  code: string,
  statusCode: number,
) {
  return {
    success: false,
    data: null,
    error: {
      message,
      code,
      statusCode,
    },
  };
}