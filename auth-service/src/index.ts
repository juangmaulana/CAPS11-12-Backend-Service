import dotenv from 'dotenv';
import fastify from 'fastify';
import { authRoutes } from './routes/auth/routes.js';
import { adminRoutes } from './routes/admin/routes.js';
import { TypeBoxValidatorCompiler, type TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { handleError } from './errors/handler.js';
import { healthRoutes } from './routes/health/routes.js';

dotenv.config();

async function buildServer() {
  const app = fastify({
    requestTimeout: 10000,
    logger: 
      process.env.NODE_ENV === 'production' 
      ? true
      : {
        transport: {
          target: 'pino-pretty',
        },
      },  
  }).withTypeProvider<TypeBoxTypeProvider>();
  app.setValidatorCompiler(TypeBoxValidatorCompiler);
  app.setErrorHandler(handleError);

  app.register(import('@fastify/helmet'));
  app.register(import('@fastify/rate-limit'), { max: 100, timeWindow: '1 minute' });
  app.register(import('@fastify/redis'), { url: process.env.REDIS_URL! });
  app.register(import('@fastify/jwt'), { secret: process.env.JWT_SECRET! });
  app.register(import('@fastify/cookie'));
  app.register(import('@fastify/swagger'), { openapi: {
    openapi: '3.0.0',
    info: {
      title: 'API Docs',
      description: 'Auth service API documentation for Capstone',
      version: '1.0.0',
    },
    servers: [
      { url: `http://localhost:${process.env.PORT}`, description: 'Development server' },
    ],
    tags: [
      { name: 'Auth', description: 'Authentication & Authorization related end-points' },
      { name: 'Admin', description: 'Admin user-management end-points (admin role only)' },
      { name: 'Health', description: 'Health check and service status end-points' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        }
      }
    }
  } }); 
  app.register(import('@fastify/swagger-ui'), { routePrefix: '/api/docs' });

  app.register(authRoutes, { prefix: '/api/auth' });
  app.register(adminRoutes, { prefix: '/api/admin' });
  app.register(healthRoutes, { prefix: '/api/health' });

  return app;
};

async function start() {
  const app = await buildServer();
  const port = Number(process.env.PORT) || 3000;

  try {
    await app.listen({ port: port, host: '0.0.0.0' });
    console.log(`Auth service running on port ${port}`);
  } catch (e) {
    app.log.error(e);
    process.exit(1);
  }
}

start();