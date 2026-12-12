FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG VITE_APP_ENV=preview
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLIC_KEY
ENV VITE_APP_ENV=$VITE_APP_ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL VITE_SUPABASE_PUBLIC_KEY=$VITE_SUPABASE_PUBLIC_KEY VITE_MOBILE_BORROWER=true VITE_HOSTED_SERVICES_ENABLED=true VITE_RELEASE_ACCESS_ENABLED=true VITE_ALLOW_DEMO=false
RUN npm run build && npm prune --omit=dev
FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY --from=build /app/public/notification-rule-core.js ./public/notification-rule-core.js
COPY --from=build /app/public/faq-knowledge.json ./public/faq-knowledge.json
COPY --from=build /app/public/locales/filipino-content.json ./public/locales/filipino-content.json
USER node
EXPOSE 8080
CMD ["node","server/cloud-run.cjs"]
