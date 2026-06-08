export const authConfig = {
  resetCodeTtl: Number(process.env.RESET_CODE_TTL ?? 15 * 60),
  resetTokenTtl: Number(process.env.RESET_TOKEN_TTL ?? 15 * 60),
  refreshTokenTtl: Number(process.env.REFRESH_TOKEN_TTL ?? 30 * 24 * 60 * 60),
  accessTokenTtl: Number(process.env.ACCESS_TOKEN_TTL ?? 15 * 60),
};