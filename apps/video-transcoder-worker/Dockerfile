FROM mirror.gcr.io/library/golang:1.24-alpine AS builder
WORKDIR /src
COPY apps/video-transcoder-worker/go.mod ./go.mod
COPY apps/video-transcoder-worker/main.go ./main.go
COPY apps/video-transcoder-worker/internal ./internal
RUN GOCACHE=/tmp/go-build go build -o /out/video-transcoder-worker .

FROM mirror.gcr.io/library/alpine:3.22
RUN apk add --no-cache ffmpeg dumb-init
WORKDIR /app
COPY --from=builder /out/video-transcoder-worker /usr/local/bin/video-transcoder-worker
RUN mkdir -p /tmp/video-processing && chown 1000:1000 /tmp/video-processing
USER 1000:1000
ENV PORT=3023
ENV HOST=0.0.0.0
ENV VIDEO_TRANSCODER_OUTPUT_ROOT=/tmp/video-processing
EXPOSE 3023
CMD ["dumb-init", "/usr/local/bin/video-transcoder-worker"]
