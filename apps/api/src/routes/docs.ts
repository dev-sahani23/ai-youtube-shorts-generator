import { Router } from "express";
import swaggerUi from "swagger-ui-express";
import { z } from "zod";
import { OpenAPIRegistry, OpenApiGeneratorV3, extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  AuthRegisterRequestSchema,
  AuthLoginRequestSchema,
  SubmitSourceVideoRequestSchema,
  UpdateShortRequestSchema,
  UserDTOSchema,
  SourceVideoDTOSchema,
  GeneratedShortDTOSchema,
  DashboardStatsDTOSchema,
} from "@youtube-short/shared";

// Extend Zod with OpenAPI methods
extendZodWithOpenApi(z);

const registry = new OpenAPIRegistry();

// Register Schemas
registry.register("AuthRegisterRequest", AuthRegisterRequestSchema);
registry.register("AuthLoginRequest", AuthLoginRequestSchema);
registry.register("SubmitSourceVideoRequest", SubmitSourceVideoRequestSchema);
registry.register("UpdateShortRequest", UpdateShortRequestSchema);
registry.register("UserDTO", UserDTOSchema);
registry.register("SourceVideoDTO", SourceVideoDTOSchema);
registry.register("GeneratedShortDTO", GeneratedShortDTOSchema);
registry.register("DashboardStatsDTO", DashboardStatsDTOSchema);

// Register Core Endpoints
registry.registerPath({
  method: "post",
  path: "/api/auth/login",
  description: "User authentication session login",
  request: {
    body: {
      content: { "application/json": { schema: AuthLoginRequestSchema } },
    },
  },
  responses: {
    200: {
      description: "Logged in successfully",
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/source-videos",
  description: "List paginated source videos",
  responses: {
    200: {
      description: "List of source videos",
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/source-videos",
  description: "Submit new YouTube video for processing",
  request: {
    body: {
      content: { "application/json": { schema: SubmitSourceVideoRequestSchema } },
    },
  },
  responses: {
    201: {
      description: "Video queued for processing",
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/dashboard/stats",
  description: "Get creator dashboard analytics",
  responses: {
    200: {
      description: "Analytics statistics",
    },
  },
});

const generator = new OpenApiGeneratorV3(registry.definitions);
const openApiDoc = generator.generateDocument({
  openapi: "3.0.0",
  info: {
    title: "AI YouTube Shorts Generator API",
    version: "1.0.0",
    description: "Production REST API for autonomous YouTube short clip generation and publishing",
  },
});

const router = Router();
router.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiDoc));
router.get("/docs.json", (_req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.send(openApiDoc);
});

export default router;
