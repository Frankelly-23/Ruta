FROM node:20

# Install adb and clean apt cache
RUN apt-get update && apt-get install -y --no-install-recommends android-tools-adb && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy package files and install dependencies
COPY package*.json ./
RUN npm install

# Copy frontend source code
COPY . .

# Ensure launcher script is executable
RUN chmod +x ./expo-android

EXPOSE 8081 19000 19001 19002

CMD ["./expo-android"]
