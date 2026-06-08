import { assignRole, listUsers } from './admin.service.js';
import { changePassword, forgotPassword, resetPassword, verifyResetCode } from './password.service.js';
import { clearRefreshToken, generateAccessToken, generateRefreshToken, invalidateAllUserRefreshToken, rotateTokens } from './token.service.js';
import { getUserProfile, login, register } from './user.service.js';

export const AuthService = {
  user: {
    profile: getUserProfile,
    register,
    login,
  },
  admin: {
    listUsers,
    assignRole,
  },
  token: {
    generateAccessToken,
    generateRefreshToken,
    clearRefreshToken,
    rotate: rotateTokens,
    invalidateAll: invalidateAllUserRefreshToken,
  },
  password: {
    forgot: forgotPassword,
    reset: resetPassword,
    change: changePassword,
    verifyResetCode
  },
}