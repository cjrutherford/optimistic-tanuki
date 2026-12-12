package transcode

import (
	"context"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"syscall"
	"time"
)

const (
	maxSource    = 25 << 20
	maxOutput    = 96 << 20
	maxWorkspace = 1 << 30
	maxParallel  = 2
	jobTimeout   = 5 * time.Minute
	retention    = time.Hour
)

var errCapacity = errors.New("video processing storage limit")

func checkSpace(root string) error {
	var stat syscall.Statfs_t
	if err := syscall.Statfs(root, &stat); err != nil || stat.Bavail*uint64(stat.Bsize) < 2*maxOutput {
		return errCapacity
	}
	// Reserve room for both active jobs even if neither has written output yet.
	return withinBudget(root, maxWorkspace-maxParallel*maxOutput)
}

func withinBudget(dir string, remaining int64) error {
	return filepath.WalkDir(dir, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			if os.IsNotExist(err) {
				return nil
			}
			return err
		}
		if entry.IsDir() {
			if path == filepath.Join(dir, ".deletion-fences") {
				return filepath.SkipDir
			}
			return nil
		}
		info, err := entry.Info()
		if os.IsNotExist(err) {
			return nil
		}
		if err != nil || !info.Mode().IsRegular() {
			return errCapacity
		}
		remaining -= info.Size()
		if remaining < 0 {
			return errCapacity
		}
		return nil
	})
}

// Preserve deletion fences, active jobs and directories outside the job namespace.
func (w *Worker) Prune(now time.Time) error {
	root, err := w.ensureRoot()
	if err != nil {
		return err
	}
	entries, err := os.ReadDir(root)
	if err != nil {
		return err
	}
	for _, entry := range entries {
		id := entry.Name()
		if !entry.IsDir() || !validUUID(id) {
			continue
		}
		info, err := entry.Info()
		if err != nil || now.Sub(info.ModTime()) < retention {
			continue
		}
		ctx, cancel := context.WithTimeout(context.Background(), time.Second)
		lock, err := acquireLock(ctx, root, id, syscall.LOCK_NB)
		cancel()
		if err != nil {
			continue
		}
		dir := filepath.Join(root, id)
		fresh, err := os.Lstat(dir)
		if err == nil && os.SameFile(info, fresh) && now.Sub(fresh.ModTime()) >= retention && validateOutputDir(root, id) == nil {
			err = w.removeAll(dir)
		}
		lock.Close()
		if err != nil && !os.IsNotExist(err) {
			return err
		}
	}
	return nil
}
