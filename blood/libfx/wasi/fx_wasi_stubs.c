/*
 * Freestanding WASI preview1 POSIX compatibility stubs for linking fx.libfx
 * (wasm32-wasi) with Blood 0.0.22 k2-objects.
 *
 * Verified against Blood 0.0.23 (#304e45c1, store vintage #ce5d0f30).
 */
typedef unsigned char uint8_t;
typedef unsigned short uint16_t;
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

/* -------------------------------------------------------------------------
 * Upstream libfx WASM host imports (`fx` module), src/wasm_core_main.zig and
 * src/core/hosts/js_host_*.zig / src/gateway/js_host_*.zig /
 * src/session/js_host_*.zig / src/ui/terminal/wasm_terminal.zig.
 * Mirrors sdk/wasm-runtime.js:1014-1067 (38 imports, exact names/signatures).
 *
 * Clang's import_module("fx") emits each declaration as a WASM import from
 * module "fx" (not "env"), so Blood's `@export("fx_*")` C ABI exports keep
 * their own namespace with no symbol collision. The hidden retained anchor
 * keeps every import in the linker's import section under --gc-sections
 * without adding any WASM exports or executing any host call.
 * ------------------------------------------------------------------------- */
#define FX_HOST_IMPORT(name) __attribute__((import_module("fx"), import_name(name)))

struct fx_wasm_workspace_exec_record {
    int exit_code;
    unsigned int stdout_offset;
    unsigned int stdout_copied;
    unsigned int stdout_total;
    unsigned int stderr_offset;
    unsigned int stderr_copied;
    unsigned int stderr_total;
    unsigned int flags;
};

struct fx_wasm_workspace_read_record {
    unsigned int total_bytes;
    unsigned int copied_bytes;
};

FX_HOST_IMPORT("fx_term_poll_input") int fx_term_poll_input(int timeout_ms);
FX_HOST_IMPORT("fx_clipboard_copy") int fx_clipboard_copy(const uint8_t *text_ptr, size_t text_len);
FX_HOST_IMPORT("fx_prompt_history_available") int fx_prompt_history_available(void);
FX_HOST_IMPORT("fx_workspace_available") int fx_workspace_available(void);
FX_HOST_IMPORT("fx_workspace_info") int fx_workspace_info(uint8_t *out_ptr, size_t out_cap);
FX_HOST_IMPORT("fx_workspace_exec") int fx_workspace_exec(
    const uint8_t *command_ptr, size_t command_len,
    unsigned int timeout_ms,
    uint8_t *output_ptr, size_t output_cap,
    struct fx_wasm_workspace_exec_record *result_ptr);
FX_HOST_IMPORT("fx_workspace_read_file") int fx_workspace_read_file(
    const uint8_t *path_ptr, size_t path_len,
    uint8_t *out_ptr, size_t out_cap,
    struct fx_wasm_workspace_read_record *result_ptr);
FX_HOST_IMPORT("fx_http_stream_open") int fx_http_stream_open(
    const uint8_t *method_ptr, size_t method_len,
    const uint8_t *url_ptr, size_t url_len,
    const uint8_t *headers_ptr, size_t headers_len,
    const uint8_t *body_ptr, size_t body_len);
FX_HOST_IMPORT("fx_http_stream_status") int fx_http_stream_status(int handle, uint16_t *status_out);
FX_HOST_IMPORT("fx_http_stream_next") int fx_http_stream_next(int handle, uint8_t *out_ptr, size_t out_cap);
FX_HOST_IMPORT("fx_http_stream_close") void fx_http_stream_close(int handle);
FX_HOST_IMPORT("fx_http_stream_retry_after") int fx_http_stream_retry_after(int handle);
FX_HOST_IMPORT("fx_http_request") int fx_http_request(
    const uint8_t *method_ptr, size_t method_len,
    const uint8_t *url_ptr, size_t url_len,
    const uint8_t *headers_ptr, size_t headers_len,
    const uint8_t *body_ptr, size_t body_len,
    uint16_t *status_out, uint8_t *response_ptr, size_t response_cap);
FX_HOST_IMPORT("fx_host_tool_call") int fx_host_tool_call(
    const uint8_t *name_ptr, size_t name_len,
    const uint8_t *arguments_ptr, size_t arguments_len,
    uint8_t *output_ptr, size_t output_cap,
    uint8_t *status_ptr,
    const uint8_t *call_id_ptr, size_t call_id_len);
FX_HOST_IMPORT("fx_journal_flush") int fx_journal_flush(void);
FX_HOST_IMPORT("fx_host_tool_result_read") int fx_host_tool_result_read(size_t offset, uint8_t *ptr, size_t cap);
FX_HOST_IMPORT("fx_host_tool_result_release") void fx_host_tool_result_release(void);
FX_HOST_IMPORT("fx_steering_take") int fx_steering_take(uint8_t *output_ptr, size_t output_cap);
FX_HOST_IMPORT("fx_steering_close") void fx_steering_close(void);
FX_HOST_IMPORT("fx_steering_state") int fx_steering_state(void);
FX_HOST_IMPORT("fx_steering_yield") int fx_steering_yield(void);
FX_HOST_IMPORT("fx_attachment_size") int fx_attachment_size(uint32_t id);
FX_HOST_IMPORT("fx_attachment_take") int fx_attachment_take(uint32_t id, uint8_t *output_ptr, size_t output_cap);
FX_HOST_IMPORT("fx_attachment_put") int fx_attachment_put(const uint8_t *input_ptr, size_t input_len);
FX_HOST_IMPORT("fx_open_url") int fx_open_url(const uint8_t *url_ptr, size_t url_len);
FX_HOST_IMPORT("fx_oauth_session_load") int fx_oauth_session_load(
    uint8_t *bytes_ptr, size_t bytes_cap,
    uint8_t *revision_ptr, size_t revision_cap, size_t *revision_len_out);
FX_HOST_IMPORT("fx_oauth_session_commit") int fx_oauth_session_commit(
    const uint8_t *bytes_ptr, size_t bytes_len,
    const uint8_t *expected_revision_ptr, size_t expected_revision_len,
    uint8_t *revision_ptr, size_t revision_cap, size_t *revision_len_out);
FX_HOST_IMPORT("fx_oauth_session_remove") int fx_oauth_session_remove(
    const uint8_t *expected_revision_ptr, size_t expected_revision_len);
FX_HOST_IMPORT("fx_config_get") int fx_config_get(
    const uint8_t *id_ptr, size_t id_len, uint8_t *out_ptr, size_t out_cap);
FX_HOST_IMPORT("fx_config_set") int fx_config_set(
    const uint8_t *id_ptr, size_t id_len, const uint8_t *value_ptr, size_t value_len);
FX_HOST_IMPORT("fx_prompt_history_load") int fx_prompt_history_load(
    const uint8_t *workspace_ptr, size_t workspace_len, size_t limit,
    uint8_t *out_ptr, size_t out_cap);
FX_HOST_IMPORT("fx_prompt_history_append") int fx_prompt_history_append(
    int64_t timestamp_ms,
    const uint8_t *workspace_ptr, size_t workspace_len,
    const uint8_t *text_ptr, size_t text_len);
FX_HOST_IMPORT("fx_prompt_history_clear") int fx_prompt_history_clear(
    const uint8_t *workspace_ptr, size_t workspace_len);
FX_HOST_IMPORT("fx_session_load") int fx_session_load(
    const uint8_t *id_ptr, size_t id_len,
    uint8_t *bytes_ptr, size_t bytes_cap,
    uint8_t *revision_ptr, size_t revision_cap, size_t *revision_len_out);
FX_HOST_IMPORT("fx_session_commit") int fx_session_commit(
    const uint8_t *id_ptr, size_t id_len,
    const uint8_t *bytes_ptr, size_t bytes_len,
    const uint8_t *expected_revision_ptr, size_t expected_revision_len,
    uint8_t *revision_ptr, size_t revision_cap, size_t *revision_len_out);
FX_HOST_IMPORT("fx_session_list") int fx_session_list(uint8_t *response_ptr, size_t response_cap);
FX_HOST_IMPORT("fx_session_remove") int fx_session_remove(const uint8_t *id_ptr, size_t id_len);
FX_HOST_IMPORT("fx_term_size") void fx_term_size(uint16_t *cols, uint16_t *rows);

/* Not callable: keeps all 38 `fx` imports alive in wasm-ld --gc-sections. */
__attribute__((visibility("hidden"), used, retain))
void __fx_wasm_host_imports_retain(void) {
    (void)fx_term_poll_input(0);
    (void)fx_clipboard_copy((const uint8_t *)0, 0);
    (void)fx_prompt_history_available();
    (void)fx_workspace_available();
    (void)fx_workspace_info((uint8_t *)0, 0);
    (void)fx_workspace_exec((const uint8_t *)0, 0, 0u, (uint8_t *)0, 0, (struct fx_wasm_workspace_exec_record *)0);
    (void)fx_workspace_read_file((const uint8_t *)0, 0, (uint8_t *)0, 0, (struct fx_wasm_workspace_read_record *)0);
    (void)fx_http_stream_open((const uint8_t *)0, 0, (const uint8_t *)0, 0, (const uint8_t *)0, 0, (const uint8_t *)0, 0);
    (void)fx_http_stream_status(0, (uint16_t *)0);
    (void)fx_http_stream_next(0, (uint8_t *)0, 0);
    fx_http_stream_close(0);
    (void)fx_http_stream_retry_after(0);
    (void)fx_http_request((const uint8_t *)0, 0, (const uint8_t *)0, 0, (const uint8_t *)0, 0, (const uint8_t *)0, 0, (uint16_t *)0, (uint8_t *)0, 0);
    (void)fx_host_tool_call((const uint8_t *)0, 0, (const uint8_t *)0, 0, (uint8_t *)0, 0, (uint8_t *)0, (const uint8_t *)0, 0);
    (void)fx_journal_flush();
    (void)fx_host_tool_result_read(0, (uint8_t *)0, 0);
    fx_host_tool_result_release();
    (void)fx_steering_take((uint8_t *)0, 0);
    fx_steering_close();
    (void)fx_steering_state();
    (void)fx_steering_yield();
    (void)fx_attachment_size(0u);
    (void)fx_attachment_take(0u, (uint8_t *)0, 0);
    (void)fx_attachment_put((const uint8_t *)0, 0);
    (void)fx_open_url((const uint8_t *)0, 0);
    (void)fx_oauth_session_load((uint8_t *)0, 0, (uint8_t *)0, 0, (size_t *)0);
    (void)fx_oauth_session_commit((const uint8_t *)0, 0, (const uint8_t *)0, 0, (uint8_t *)0, 0, (size_t *)0);
    (void)fx_oauth_session_remove((const uint8_t *)0, 0);
    (void)fx_config_get((const uint8_t *)0, 0, (uint8_t *)0, 0);
    (void)fx_config_set((const uint8_t *)0, 0, (const uint8_t *)0, 0);
    (void)fx_prompt_history_load((const uint8_t *)0, 0, 0, (uint8_t *)0, 0);
    (void)fx_prompt_history_append(0LL, (const uint8_t *)0, 0, (const uint8_t *)0, 0);
    (void)fx_prompt_history_clear((const uint8_t *)0, 0);
    (void)fx_session_load((const uint8_t *)0, 0, (uint8_t *)0, 0, (uint8_t *)0, 0, (size_t *)0);
    (void)fx_session_commit((const uint8_t *)0, 0, (const uint8_t *)0, 0, (const uint8_t *)0, 0, (uint8_t *)0, 0, (size_t *)0);
    (void)fx_session_list((uint8_t *)0, 0);
    (void)fx_session_remove((const uint8_t *)0, 0);
    fx_term_size((uint16_t *)0, (uint16_t *)0);
}
