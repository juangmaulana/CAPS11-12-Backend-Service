import { type FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { registerRoute } from './register.route.js';
import { loginRoute } from './login.route.js';
import { refreshRoute } from './refresh.route.js';
import { logoutRoute } from './logout.route.js';
import { profileRoute } from './profile.route.js';
import { forgotPasswordRoute } from './forgot-password.route.js';
import { verifyResetCodeRoute } from './verify-reset-code.route.js';
import { resetPasswordRoute } from './reset-password.route.js';
import { authenticateRoute } from './authenticate.route.js';
import { changePasswordRoute } from './change-password.route.js';
// import { cookieRoute } from './cookie.route.js';

export const authRoutes: FastifyPluginAsyncTypebox = async (fastify) => {
  await fastify.register(authenticateRoute);
  await fastify.register(profileRoute);
  await fastify.register(registerRoute);
  await fastify.register(loginRoute);
  await fastify.register(refreshRoute);
  await fastify.register(logoutRoute);
  await fastify.register(forgotPasswordRoute);
  await fastify.register(verifyResetCodeRoute);
  await fastify.register(resetPasswordRoute);
  await fastify.register(changePasswordRoute);
  // await fastify.register(cookieRoute);
};