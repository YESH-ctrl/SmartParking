# ==============================================================================
# Production Dockerfile - Smart Parking System
# Multi-stage build: Node builder -> Nginx unprivileged production runtime
# ==============================================================================

# Stage 1: Build Application
FROM node:22-alpine AS builder

WORKDIR /app

# Copy dependency manifests
COPY package*.json ./

# Install clean dependencies
RUN npm ci

# Copy project source
COPY . .

# Compile optimized static bundle
RUN npm run build

# Stage 2: Production Nginx Server
FROM nginx:alpine AS runner

# Copy customized NGINX configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy build artifacts to nginx public directory
COPY --from=builder /app/dist /usr/share/nginx/html

# Expose standard web traffic port
EXPOSE 80

# Run nginx in foreground
CMD ["nginx", "-g", "daemon off;"]

