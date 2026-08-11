FROM node:20-alpine

WORKDIR /app

# Install curl for healthchecks
RUN apk add --no-cache curl

# Copy package files and install dependencies
COPY package*.json ./
RUN npm ci || npm install

# Copy application source code
COPY . .

EXPOSE 2323

CMD ["npm", "start"]
