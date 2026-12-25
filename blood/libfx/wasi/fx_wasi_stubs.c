/*
 * Freestanding WASI preview1 POSIX compatibility stubs for linking fx.libfx
 * (wasm32-wasi) with Blood 0.0.22 k2-objects.
 *
 * Verified against Blood 0.0.23 (#304e45c1, store vintage #ce5d0f30).
 */
typedef unsigned char uint8_t;
typedef unsigned int uint32_t;
typedef unsigned long long uint64_t;
typedef long long int64_t;
typedef __SIZE_TYPE__ size_t;

int usleep(uint32_t usec) { (void)usec; return 0; }
int isatty(int fd) { (void)fd; return 0; }
int ioctl(int fd, uint64_t req, void *arg) { (void)fd; (void)req; (void)arg; return -1; }
int getentropy(void *buf, size_t len) {
    uint8_t *p = (uint8_t *)buf;
    for (size_t i = 0; i < len; i++) p[i] = 0;
    return 0;
}
int __wasi_clock_time_get(uint32_t id, uint64_t precision, uint64_t *time) {
    (void)id; (void)precision;
    if (time) *time = 0;
    return 0;
}
int open(const char *path, int flags, ...) { (void)path; (void)flags; return -1; }
int openat(int dirfd, const char *path, int flags, ...) {
    (void)dirfd; (void)path; (void)flags;
    return -1;
}
int close(int fd) { (void)fd; return 0; }
int rmdir(const char *path) { (void)path; return -1; }
int unlink(const char *path) { (void)path; return -1; }
int unlinkat(int dirfd, const char *path, int flags) {
    (void)dirfd; (void)path; (void)flags;
    return -1;
}
int mkdir(const char *path, uint32_t mode) { (void)path; (void)mode; return -1; }
int rename(const char *oldpath, const char *newpath) {
    (void)oldpath; (void)newpath;
    return -1;
}
int fchmod(int fd, uint32_t mode) { (void)fd; (void)mode; return 0; }
int fcntl(int fd, int cmd, ...) { (void)fd; (void)cmd; return -1; }
int fsync(int fd) { (void)fd; return 0; }
int fstat(int fd, void *buf) { (void)fd; (void)buf; return -1; }
int lstat(const char *path, void *buf) { (void)path; (void)buf; return -1; }
int fstatat(int dirfd, const char *path, void *buf, int flags) {
    (void)dirfd; (void)path; (void)buf; (void)flags;
    return -1;
}
int64_t pread(int fd, void *buf, size_t count, int64_t offset) {
    (void)fd; (void)buf; (void)count; (void)offset;
    return -1;
}
int64_t readlink(const char *path, char *buf, size_t bufsiz) {
    (void)path; (void)buf; (void)bufsiz;
    return -1;
}
/* Blood 0.0.23 std's sys.cwd calls getcwd with an (i32, i32) -> i64 signature. */
uint64_t getcwd(char *buf, size_t size) {
    (void)size;
    return buf ? (uint64_t)(size_t)buf : 0ULL;
}
int poll(void *fds, uint64_t nfds, int timeout) {
    (void)fds; (void)nfds; (void)timeout;
    return 0;
}
int getsockopt(int fd, int level, int optname, void *optval, uint32_t *optlen) {
    (void)fd; (void)level; (void)optname; (void)optval; (void)optlen;
    return -1;
}
int setsockopt(int fd, int level, int optname, const void *optval, uint32_t optlen) {
    (void)fd; (void)level; (void)optname; (void)optval; (void)optlen;
    return -1;
}
int shutdown(int fd, int how) { (void)fd; (void)how; return -1; }
int64_t send(int fd, const void *buf, size_t len, int flags) {
    (void)fd; (void)buf; (void)len; (void)flags;
    return -1;
}
int getaddrinfo(const char *node, const char *service, const void *hints, void **res) {
    (void)node; (void)service; (void)hints;
    if (res) *res = (void *)0;
    return -1;
}
void freeaddrinfo(void *res) { (void)res; }
