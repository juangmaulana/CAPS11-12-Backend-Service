
import Fastify from "fastify";
import { audit } from './service.js';

const app = Fastify({
  logger: true,
  bodyLimit: 1024 * 1024,
  ajv: {
    customOptions: {
      coerceTypes: true,
    },
  },
});

app.post(
  "/api/audit/log",
  {
    schema: {
      body: {
        type: "object",
        additionalProperties: false,
        required: ["actorId", "entityId", "entityType", "action"],
        properties: {
          actorId: {
            type: "string",
            minLength: 1,
            maxLength: 255,
          },
          entityId: {
            type: "string",
            minLength: 1,
            maxLength: 255,
          },
          entityType: {
            type: "string",
            minLength: 1,
            maxLength: 255,
          },
          action: {
            type: "string",
            enum: ["CREATE", "UPDATE", "DELETE"],
          },
          message: {
            type: "string",
            maxLength: 1000,
          },
        },
      },
    },
  },
  async (request) => {
    const result = await audit.log(
      request.body as {
        actorId: string;
        entityId: string;
        entityType: string;
        action: "CREATE" | "UPDATE" | "DELETE";
        message?: string;
      }
    );

    return {
      success: true,
      data: result
    }
  }
);

app.get(
  "/api/audit",
  {
    schema: {
      querystring: {
        type: "object",
        additionalProperties: false,
        properties: {
          entityType: {
            type: "string",
          },
          action: {
            type: "string",
          },
          limit: {
            type: "integer",
            minimum: 1,
            maximum: 100,
            default: 20,
          },
          page: {
            type: "integer",
            minimum: 1,
            default: 1,
          },
        },
      },
    },
  },
  async (request) => {
    const result = await audit.get.list(request.query as any);

    return {
      success: true,
      data: result
    } 
  }
);

app.get(
  "/api/audit/:id",
  {
    schema: {
      params: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: {
            type: "string",
            minLength: 1,
          },
        },
      },
    },
  },
  async (request, reply) => {
    const { id } = request.params as { id: string };

    const result = await audit.get.byId(id);

    if (!result) {
      return reply.code(404).send({
        success: false,
        error: "Audit record not found",
      });
    }

    return {
      success: true,
      data: result
    };
  }
);

const start = async () => {
  try {
    await app.listen({
      host: "0.0.0.0",
      port: Number(process.env.PORT ?? 3001),
    });

    console.log("Audit API started");
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
};

start();