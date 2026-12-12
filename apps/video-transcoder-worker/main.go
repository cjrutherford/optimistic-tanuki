package main

import (
	"bufio"
	"context"
	"encoding/json"
	"log"
	"net"
	"os"
	"strconv"
	"syscall"
	"time"

	"github.com/cjrutherford/optimistic-tanuki/video-transcoder-worker/internal/protocol"
	"github.com/cjrutherford/optimistic-tanuki/video-transcoder-worker/internal/transcode"
)

func main() {
	// FFmpeg inherits this hard per-file limit. A failed encode must never
	// return a successful but truncated playback file.
	if err := syscall.Setrlimit(syscall.RLIMIT_FSIZE, &syscall.Rlimit{Cur: 25 << 20, Max: 25 << 20}); err != nil {
		log.Fatal("cannot enforce video file limit")
	}
	port := envInt("PORT", 3022)
	host := envString("HOST", "0.0.0.0")
	outputRoot := envString("VIDEO_TRANSCODER_OUTPUT_ROOT", "/tmp/video-processing")

	worker := transcode.New(outputRoot)
	go func() {
		ticker := time.NewTicker(10 * time.Minute)
		defer ticker.Stop()
		for {
			if err := worker.Prune(time.Now()); err != nil {
				log.Print("video workspace cleanup failed")
			}
			<-ticker.C
		}
	}()
	listener, err := net.Listen("tcp", net.JoinHostPort(host, strconv.Itoa(port)))
	if err != nil {
		log.Fatalf("listen: %v", err)
	}
	defer listener.Close()

	log.Printf("video transcoder worker listening on %s:%d", host, port)

	for {
		conn, err := listener.Accept()
		if err != nil {
			log.Printf("accept: %v", err)
			continue
		}

		go handleConnection(conn, worker)
	}
}

func handleConnection(conn net.Conn, worker *transcode.Worker) {
	defer conn.Close()

	conn.SetReadDeadline(time.Now().Add(10 * time.Second))
	reader := bufio.NewReaderSize(conn, 16384)
	line, err := reader.ReadSlice('\n')
	if err != nil {
		writeResponse(conn, protocol.Response{OK: false, Error: err.Error()})
		return
	}

	var request protocol.Request
	if err := json.Unmarshal(line, &request); err != nil {
		writeResponse(conn, protocol.Response{OK: false, Error: err.Error()})
		return
	}

	if request.Command != "transcode-video" {
		if request.Command == "fence-video" {
			var fenceRequest protocol.FenceVideoRequest
			if err := json.Unmarshal(request.Request, &fenceRequest); err != nil {
				writeResponse(conn, protocol.Response{OK: false, Error: "fence rejected"})
				return
			}
			result, err := worker.Fence(context.Background(), fenceRequest)
			if err != nil {
				writeResponse(conn, protocol.Response{OK: false, Error: "fence rejected"})
				return
			}
			writeResponse(conn, protocol.Response{OK: true, Deletion: result})
			return
		}
		writeResponse(conn, protocol.Response{OK: false, Error: "unsupported command"})
		return
	}

	var job protocol.TranscodeJob
	if err := json.Unmarshal(request.Request, &job); err != nil {
		writeResponse(conn, protocol.Response{OK: false, Error: "request rejected"})
		return
	}
	result, err := worker.Process(context.Background(), job)
	if err != nil {
		writeResponse(conn, protocol.Response{OK: false, Error: err.Error()})
		return
	}

	writeResponse(conn, protocol.Response{OK: true, Result: result})
}

func writeResponse(conn net.Conn, response protocol.Response) {
	conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
	encoded, err := json.Marshal(response)
	if err != nil {
		log.Printf("marshal response: %v", err)
		return
	}
	_, _ = conn.Write(append(encoded, '\n'))
}

func envString(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

func envInt(key string, fallback int) int {
	if value := os.Getenv(key); value != "" {
		parsed, err := strconv.Atoi(value)
		if err == nil {
			return parsed
		}
	}
	return fallback
}
