export const OPENAPI_SPEC = {
  openapi: "3.1.0",
  info: {
    title: "Notion Clone Public API",
    version: "1.0.0",
    description:
      "REST API v1 for reading and writing pages, blocks, databases, rows, users, and search results using workspace-scoped Bearer tokens.",
  },
  servers: [{ url: "/api/v1", description: "Public API v1" }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "API Token (ntn_...)",
      },
    },
    schemas: {
      Error: {
        type: "object",
        required: ["error"],
        properties: {
          error: { type: "string" },
        },
      },
      PageSummary: {
        type: "object",
        required: ["id", "workspaceId", "title", "kind", "createdAt", "updatedAt"],
        properties: {
          id: { type: "string", format: "uuid" },
          workspaceId: { type: "string", format: "uuid" },
          parentId: { type: ["string", "null"], format: "uuid" },
          databaseId: { type: ["string", "null"], format: "uuid" },
          kind: { type: "string", enum: ["page", "database"] },
          title: { type: "string" },
          icon: { type: ["string", "null"] },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      BlockNode: {
        type: "object",
        required: ["type"],
        properties: {
          type: { type: "string" },
          attrs: { type: "object" },
          content: { type: "array", items: { type: "object" } },
          text: { type: "string" },
        },
      },
      DatabaseQueryRequest: {
        type: "object",
        properties: {
          filter: {
            type: "object",
            description: "M8 filter group (AND/OR conditions)",
          },
          sorts: {
            type: "array",
            items: {
              type: "object",
              required: ["propertyId", "direction"],
              properties: {
                propertyId: { type: "string" },
                direction: { type: "string", enum: ["asc", "desc"] },
              },
            },
          },
          search: { type: "string" },
          limit: { type: "integer", minimum: 1, maximum: 100 },
          cursor: { type: ["string", "null"] },
        },
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    "/pages": {
      get: {
        summary: "List workspace pages",
        tags: ["Pages"],
        parameters: [
          { name: "parentId", in: "query", schema: { type: "string", format: "uuid" } },
          { name: "limit", in: "query", schema: { type: "integer" } },
        ],
        responses: {
          "200": {
            description: "Array of pages accessible to the token",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["pages"],
                  properties: {
                    pages: { type: "array", items: { $ref: "#/components/schemas/PageSummary" } },
                  },
                },
              },
            },
          },
        },
      },
      post: {
        summary: "Create a page",
        tags: ["Pages"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  parentId: { type: ["string", "null"], format: "uuid" },
                  icon: { type: ["string", "null"] },
                  markdown: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "Created page" },
        },
      },
    },
    "/pages/{pageId}": {
      get: {
        summary: "Retrieve a page",
        tags: ["Pages"],
        parameters: [
          {
            name: "pageId",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: {
          "200": { description: "Page detail" },
          "404": { description: "Not found" },
        },
      },
      patch: {
        summary: "Update page metadata",
        tags: ["Pages"],
        parameters: [
          {
            name: "pageId",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  icon: { type: ["string", "null"] },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Updated page" },
        },
      },
      delete: {
        summary: "Archive (soft-delete) a page",
        tags: ["Pages"],
        parameters: [
          {
            name: "pageId",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: {
          "200": { description: "Archived page" },
        },
      },
    },
    "/pages/{pageId}/blocks": {
      get: {
        summary: "Get page blocks",
        tags: ["Blocks"],
        parameters: [
          {
            name: "pageId",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: {
          "200": { description: "TipTap block document" },
        },
      },
      put: {
        summary: "Replace or append blocks on a page",
        tags: ["Blocks"],
        parameters: [
          {
            name: "pageId",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  mode: { type: "string", enum: ["replace", "append"] },
                  blocks: { type: "array", items: { $ref: "#/components/schemas/BlockNode" } },
                  markdown: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Updated blocks" },
        },
      },
    },
    "/databases/{databaseId}": {
      get: {
        summary: "Retrieve database schema and views",
        tags: ["Databases"],
        parameters: [
          {
            name: "databaseId",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: {
          "200": { description: "Database schema and properties" },
        },
      },
    },
    "/databases/{databaseId}/rows": {
      post: {
        summary: "Create a database row",
        tags: ["Databases"],
        parameters: [
          {
            name: "databaseId",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  properties: { type: "object" },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "Created row" },
        },
      },
    },
    "/databases/{databaseId}/query": {
      post: {
        summary: "Query database rows using M8 filter/sort format",
        tags: ["Databases"],
        parameters: [
          {
            name: "databaseId",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/DatabaseQueryRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Matching rows, nextCursor, and aggregates" },
        },
      },
    },
    "/users": {
      get: {
        summary: "List workspace members",
        tags: ["Users"],
        responses: {
          "200": { description: "Workspace members" },
        },
      },
    },
    "/search": {
      get: {
        summary: "Search workspace pages",
        tags: ["Search"],
        parameters: [{ name: "q", in: "query", required: true, schema: { type: "string" } }],
        responses: {
          "200": { description: "Search results" },
        },
      },
    },
  },
} as const;
