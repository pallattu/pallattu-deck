# Build from the repository root.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/ packages/
COPY extensions/mcp-core/ extensions/mcp-core/
COPY extensions/mcp-flow/ extensions/mcp-flow/
COPY extensions/chatgpt-flow/ extensions/chatgpt-flow/
RUN npm ci --ignore-scripts && npm ci --prefix extensions/mcp-flow --ignore-scripts && npm run build:flow-plugin

FROM node:22-bookworm-slim
WORKDIR /app
COPY --from=build /app/packages/flow/package.json node_modules/@pallattu/flow/
COPY --from=build /app/packages/flow/dist node_modules/@pallattu/flow/dist
COPY --from=build /app/extensions/mcp-flow/node_modules extensions/mcp-flow/node_modules
COPY --from=build /app/extensions/mcp-flow/package.json extensions/mcp-flow/
COPY --from=build /app/extensions/mcp-core/ extensions/mcp-core/
COPY --from=build /app/extensions/mcp-flow/src/*.mjs extensions/mcp-flow/src/
COPY --from=build /app/extensions/mcp-flow/dist extensions/mcp-flow/dist
COPY --from=build /app/extensions/chatgpt-flow/*.mjs extensions/chatgpt-flow/
COPY --from=build /app/extensions/chatgpt-flow/dist extensions/chatgpt-flow/dist
ENV HOST=0.0.0.0 PORT=8787
USER node
EXPOSE 8787
ENTRYPOINT ["node", "extensions/mcp-flow/src/server.mjs"]
CMD ["--widget"]
