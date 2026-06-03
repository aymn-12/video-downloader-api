FROM oven/bun:1-slim

# Install required dependencies for video processing (Python 3 and FFmpeg)
RUN apt-get update && apt-get install -y \
    python3 \
    python3-pip \
    ffmpeg \
    aria2 \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Download the latest yt-dlp binary to ensure it's up to date
RUN curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp && \
    chmod a+rx /usr/local/bin/yt-dlp

WORKDIR /app

# Copy package files and install production dependencies
COPY package.json bun.lock ./
RUN bun install --production --no-frozen-lockfile

# Copy the rest of the application code
COPY . .

# Set environment variables for production
ENV NODE_ENV="production"
ENV YTDLP_PATH="yt-dlp"

# Expose the API port
EXPOSE 5000

# Start the application using Bun native process management (runs both api and worker via index.ts)
CMD ["bun", "run", "start"]
