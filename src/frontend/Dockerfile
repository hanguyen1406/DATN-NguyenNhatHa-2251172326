# Multi-stage Docker build for Next.js Frontend
FROM node:20-alpine AS builder
WORKDIR /app
COPY frontend/package*.json ./
RUN npm install
COPY frontend/ ./
WORKDIR /vm-engine
COPY vm-engine/package*.json ./
RUN npm install
COPY vm-engine/ ./
ARG NEXT_PUBLIC_BACKEND_URL=http://localhost:8080
ARG VM_SIGNATURE_SALT
ENV NEXT_PUBLIC_BACKEND_URL=$NEXT_PUBLIC_BACKEND_URL
ENV VM_SIGNATURE_SALT=$VM_SIGNATURE_SALT
RUN npx ts-node compile-secure-vm.ts && cp dist/secure-reader-vm.js /app/public/secure-reader-vm.js && cd /app && npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/next.config.js ./

EXPOSE 3000
CMD ["npm", "start"]
