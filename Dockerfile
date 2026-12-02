# Multi-stage production Dockerfile for JanVoice AI
FROM node:20-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Copy dependency manifests
COPY package.json package-lock.json ./
RUN npm ci

# Builder stage
FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Set default dummy environment variables for zero-key build
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
ENV NEXT_PUBLIC_DEMO_MODE=true
ENV NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSyDemoDummyKeyForBuild123
ENV NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=janvoice-demo.firebaseapp.com
ENV NEXT_PUBLIC_FIREBASE_PROJECT_ID=janvoice-demo
ENV NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=janvoice-demo.firebasestorage.app
ENV NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=1234567890
ENV NEXT_PUBLIC_FIREBASE_APP_ID=1:1234567890:web:demo12345
ENV NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=""
ENV GEMINI_API_KEY=""

RUN npm run build

# Runner stage
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Copy built application and static assets
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next ./.next
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

USER nextjs

EXPOSE 3000

CMD ["npm", "start"]
