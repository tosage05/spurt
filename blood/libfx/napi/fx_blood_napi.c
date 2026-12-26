/* libfx-blood Node-API addon.
 *
 * Exposes the existing C-ABI convenience surface plus the full 20-export
 * low-level N-API v4 core ABI described in sdk/NAPI.md (lines 81-115):
 * handle-branded runtimes, a readiness socketpair, bounded ACP queues, an
 * attachment table and a host-owned Gateway fetch bridge. The native core
 * thread never calls Node-API; JavaScript owns fetch and AbortController.
 */
#define _POSIX_C_SOURCE 200809L
#include <node_api.h>
#include <errno.h>
#include <fcntl.h>
#include <math.h>
#include <pthread.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>
#include "../../bin/libfx_blood.h"

#define FX_LIBFX_ABI_VERSION 4
#define FX_MAX_RUNTIMES 64
#define FX_INPUT_CAP (1u << 20)
#define FX_OUTPUT_CAP (1u << 20)
#define FX_DRAIN_MAX (1u << 20)
#define FX_META_CAP (64u << 10)
#define FX_BODY_CAP (2u << 20)
#define FX_RESP_CAP (8u << 20)
#define FX_ATTACH_MAX_COUNT 128
#define FX_ATTACH_MAX_BYTES (32u << 20)
#define FX_LINE_MAX (1u << 20)
#define FX_INITIAL_BUF 65536

/* ------------------------------------------------------------------------- */
/* Small JSON helpers (no external dependency in the addon)                   */
/* ------------------------------------------------------------------------- */

static const char *json_skip_ws(const char *p) {
    while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') p++;
    return p;
}

/* Locate the value following "key": in a JSON object/at any nesting depth. */
static const char *json_value_after_key(const char *json, const char *key) {
    if (!json || !key) return NULL;
    size_t klen = strlen(key);
    int depth = 0;
    int in_str = 0, esc = 0;
    for (const char *p = json; *p; p++) {
        char c = *p;
        if (in_str) {
            if (esc) { esc = 0; continue; }
            if (c == '\\') { esc = 1; continue; }
            if (c == '"') in_str = 0;
            continue;
        }
        if (c == '"') {
            if (strncmp(p + 1, key, klen) == 0 && p[1 + klen] == '"') {
                const char *q = json_skip_ws(p + 2 + klen);
                if (*q == ':') return json_skip_ws(q + 1);
            }
            in_str = 1;
            continue;
        }
        if (c == '{' || c == '[') depth++;
        else if (c == '}' || c == ']') depth--;
    }
    (void)depth;
    return NULL;
}

static int json_get_string(const char *json, const char *key, char *out, size_t cap) {
    const char *p = json_value_after_key(json, key);
    if (!p || *p != '"' || cap == 0) return 0;
    p++;
    size_t n = 0;
    while (*p && *p != '"' && n + 1 < cap) {
        if (*p == '\\' && p[1]) {
            p++;
            char e = *p;
            if (e == 'n') out[n++] = '\n';
            else if (e == 'r') out[n++] = '\r';
            else if (e == 't') out[n++] = '\t';
            else if (e == 'u') {
                /* Decode BMP escapes into UTF-8. */
                unsigned code = 0;
                for (int i = 0; i < 4 && p[1 + i]; i++) {
                    char h = p[1 + i];
                    unsigned v = (h >= '0' && h <= '9') ? (unsigned)(h - '0')
                               : (h >= 'a' && h <= 'f') ? (unsigned)(h - 'a' + 10)
                               : (h >= 'A' && h <= 'F') ? (unsigned)(h - 'A' + 10) : 0;
                    code = (code << 4) | v;
                }
                p += 4;
                if (code < 0x80) out[n++] = (char)code;
                else if (code < 0x800) {
                    out[n++] = (char)(0xC0 | (code >> 6));
                    out[n++] = (char)(0x80 | (code & 0x3F));
                } else {
                    out[n++] = (char)(0xE0 | (code >> 12));
                    out[n++] = (char)(0x80 | ((code >> 6) & 0x3F));
                    out[n++] = (char)(0x80 | (code & 0x3F));
                }
            } else out[n++] = e;
            p++;
            continue;
        }
        out[n++] = *p++;
    }
    out[n] = '\0';
    return 1;
}

static int json_get_int(const char *json, const char *key, long long *out) {
    const char *p = json_value_after_key(json, key);
    if (!p) return 0;
    char *end = NULL;
    long long v = strtoll(p, &end, 10);
    if (end == p) return 0;
    *out = v;
    return 1;
}

static size_t json_append_escaped(char *out, size_t cap, size_t pos, const char *s) {
    if (!s) return pos;
    for (const unsigned char *p = (const unsigned char *)s; *p && pos + 8 < cap; p++) {
        unsigned char c = *p;
        if (c == '"' || c == '\\') { out[pos++] = '\\'; out[pos++] = (char)c; }
        else if (c == '\n') { out[pos++] = '\\'; out[pos++] = 'n'; }
        else if (c == '\r') { out[pos++] = '\\'; out[pos++] = 'r'; }
        else if (c == '\t') { out[pos++] = '\\'; out[pos++] = 't'; }
        else if (c < 0x20) pos += (size_t)snprintf(out + pos, cap - pos, "\\u%04x", c);
        else out[pos++] = (char)c;
    }
    return pos;
}

/* ------------------------------------------------------------------------- */
/* Bounded queues and fetch bridge                                            */
/* ------------------------------------------------------------------------- */

typedef struct FxChunk {
    uint8_t *data;
    size_t len;
    struct FxChunk *next;
} FxChunk;

typedef struct {
    pthread_mutex_t mu;
    pthread_cond_t cv;
    uint8_t *buf;
    size_t cap, len, head;
    int closed;
} FxQueue;

typedef struct {
    pthread_mutex_t mu;
    pthread_cond_t cv;
    uint32_t next_handle;
    uint32_t handle;
    int state; /* 0 idle, 1 pending takeCoreFetch, 2 active response */
    int status;
    int32_t retry_after;
    int consumed;
    int finished;
    int failed;
    int retired;
    int canceled;
    uint8_t *request_meta;
    size_t request_meta_len;
    uint8_t *request_body;
    size_t request_body_len;
    FxChunk *chunks_head;
    FxChunk *chunks_tail;
    size_t resp_bytes;
} FxFetchBridge;

typedef struct {
    uint32_t id;
    uint8_t *data;
    size_t len;
    int outbound;
} FxAttachment;

typedef struct FxHandle FxHandle;
typedef struct FxRuntime FxRuntime;
struct FxRuntime {
    FxHandle *handle;
    napi_env env;
    int slot;
    int ready[2];
    int ready_taken;
    pthread_t reader_thread;
    pthread_t prompt_thread;
    int prompt_active;
    int reader_exited;
    int exit_code;
    int shutting_down;
    FxQueue input;
    FxQueue output;
    FxFetchBridge fetch;
    pthread_mutex_t attach_mu;
    FxAttachment attachments[FX_ATTACH_MAX_COUNT];
    size_t attach_count;
    size_t attach_bytes;
    uint32_t next_attach_id;
    uint32_t next_session_id;
    /* Bounded copy of JavaScript configuration. */
    char *gateway_url;
    char *api_key;
    char *provider;
    char *model;
    char *effort;
    char *home;
    char *workspace;
    /* Blood core state for fx_core_prompt routing (one active prompt). */
    char core_session_id[128];
    int core_cancel;
};

struct FxHandle {
    FxRuntime *runtime;
    pthread_mutex_t mu;
};

static pthread_mutex_t g_lock = PTHREAD_MUTEX_INITIALIZER;
static FxRuntime *g_slots[FX_MAX_RUNTIMES];
static napi_env g_envs[FX_MAX_RUNTIMES];
static int g_env_count[FX_MAX_RUNTIMES];
static int g_signal_ignored = 0;

static void wake_ready(FxRuntime *rt) {
    if (!rt || rt->ready[1] < 0) return;
    uint8_t byte = 1;
    ssize_t n;
    do { n = write(rt->ready[1], &byte, 1); } while (n < 0 && errno == EINTR);
    /* EAGAIN means the socket is already full: a wake is pending. */
    if (n < 0 && errno != EAGAIN && errno != EWOULDBLOCK) {
        pthread_mutex_lock(&rt->fetch.mu);
        rt->shutting_down = 1;
        pthread_cond_broadcast(&rt->fetch.cv);
        pthread_mutex_unlock(&rt->fetch.mu);
    }
}

static int queue_init(FxQueue *q, size_t cap) {
    memset(q, 0, sizeof(*q));
    q->buf = (uint8_t *)malloc(cap);
    if (!q->buf) return -1;
    q->cap = cap;
    if (pthread_mutex_init(&q->mu, NULL) != 0) { free(q->buf); return -1; }
    if (pthread_cond_init(&q->cv, NULL) != 0) { pthread_mutex_destroy(&q->mu); free(q->buf); return -1; }
    return 0;
}

static void queue_close(FxQueue *q) {
    pthread_mutex_lock(&q->mu);
    q->closed = 1;
    pthread_cond_broadcast(&q->cv);
    pthread_mutex_unlock(&q->mu);
}

static void queue_free(FxQueue *q) {
    pthread_cond_destroy(&q->cv);
    pthread_mutex_destroy(&q->mu);
    free(q->buf);
    q->buf = NULL;
}

static int queue_write(FxRuntime *rt, FxQueue *q, const uint8_t *data, size_t len) {
    size_t off = 0;
    int was_empty;
    pthread_mutex_lock(&q->mu);
    while (off < len) {
        while (q->len == q->cap && !q->closed && !rt->shutting_down) {
            pthread_cond_wait(&q->cv, &q->mu);
        }
        if (q->closed || rt->shutting_down) { pthread_mutex_unlock(&q->mu); return -1; }
        was_empty = (q->len == 0);
        size_t space = q->cap - q->len;
        size_t n = len - off < space ? len - off : space;
        size_t tail = (q->head + q->len) % q->cap;
        size_t first = q->cap - tail < n ? q->cap - tail : n;
        memcpy(q->buf + tail, data + off, first);
        if (n > first) memcpy(q->buf, data + off + first, n - first);
        q->len += n;
        off += n;
        if (was_empty && q == &rt->output) {
            pthread_mutex_unlock(&q->mu);
            wake_ready(rt);
            pthread_mutex_lock(&q->mu);
        }
        pthread_cond_broadcast(&q->cv);
    }
    pthread_mutex_unlock(&q->mu);
    return 0;
}

static size_t queue_drain(FxQueue *q, uint8_t *out, size_t cap) {
    pthread_mutex_lock(&q->mu);
    size_t n = q->len < cap ? q->len : cap;
    size_t first = q->cap - q->head < n ? q->cap - q->head : n;
    memcpy(out, q->buf + q->head, first);
    if (n > first) memcpy(out + first, q->buf, n - first);
    q->head = (q->head + n) % q->cap;
    q->len -= n;
    pthread_cond_broadcast(&q->cv);
    pthread_mutex_unlock(&q->mu);
    return n;
}

/* Blocking line read for the ACP thread; returns 1 for a line, 0 for EOF. */
static int queue_read_line(FxQueue *q, char *line, size_t cap) {
    size_t n = 0;
    pthread_mutex_lock(&q->mu);
    for (;;) {
        while (q->len == 0 && !q->closed) pthread_cond_wait(&q->cv, &q->mu);
        if (q->len == 0 && q->closed) { pthread_mutex_unlock(&q->mu); return 0; }
        size_t avail = q->len;
        size_t first = q->cap - q->head < avail ? q->cap - q->head : avail;
        const uint8_t *a = q->buf + q->head;
        size_t nl = 0;
        while (nl < first && a[nl] != '\n') nl++;
        int found = nl < first;
        size_t take = found ? nl + 1 : first;
        if (n + take >= cap) {
            /* Oversized line: discard until the next newline. */
            n = 0;
            q->head = (q->head + take) % q->cap;
            q->len -= take;
            pthread_cond_broadcast(&q->cv);
            while (q->len > 0) {
                avail = q->len;
                first = q->cap - q->head < avail ? q->cap - q->head : avail;
                const uint8_t *b = q->buf + q->head;
                size_t k = 0;
                while (k < first && b[k] != '\n') k++;
                take = k < first ? k + 1 : first;
                q->head = (q->head + take) % q->cap;
                q->len -= take;
                if (k < first) break;
            }
            pthread_cond_broadcast(&q->cv);
            continue;
        }
        memcpy(line + n, a, take);
        n += take;
        q->head = (q->head + take) % q->cap;
        q->len -= take;
        pthread_cond_broadcast(&q->cv);
        if (found) {
            line[n] = '\0';
            pthread_mutex_unlock(&q->mu);
            return 1;
        }
    }
}

static void fetch_bridge_init(FxFetchBridge *b) {
    memset(b, 0, sizeof(*b));
    b->next_handle = 1;
    b->retry_after = -1;
    pthread_mutex_init(&b->mu, NULL);
    pthread_cond_init(&b->cv, NULL);
}

static void fetch_bridge_clear_request(FxFetchBridge *b) {
    free(b->request_meta);
    free(b->request_body);
    b->request_meta = NULL;
    b->request_body = NULL;
    b->request_meta_len = 0;
    b->request_body_len = 0;
}

static void fetch_bridge_clear_chunks(FxFetchBridge *b) {
    FxChunk *c = b->chunks_head;
    while (c) {
        FxChunk *next = c->next;
        free(c->data);
        free(c);
        c = next;
    }
    b->chunks_head = b->chunks_tail = NULL;
    b->resp_bytes = 0;
}

static void fetch_bridge_free(FxFetchBridge *b) {
    fetch_bridge_clear_request(b);
    fetch_bridge_clear_chunks(b);
    pthread_cond_destroy(&b->cv);
    pthread_mutex_destroy(&b->mu);
}

static void fetch_publish(FxRuntime *rt, const char *meta, size_t meta_len,
                          const char *body, size_t body_len) {
    FxFetchBridge *b = &rt->fetch;
    pthread_mutex_lock(&b->mu);
    b->request_meta = (uint8_t *)malloc(meta_len + 1);
    b->request_body = (uint8_t *)malloc(body_len + 1);
    if (b->request_meta) memcpy(b->request_meta, meta, meta_len);
    if (b->request_body) memcpy(b->request_body, body, body_len);
    b->request_meta_len = b->request_meta ? meta_len : 0;
    b->request_body_len = b->request_body ? body_len : 0;
    pthread_cond_broadcast(&b->cv);
    pthread_mutex_unlock(&b->mu);
    wake_ready(rt);
}

static void fetch_abort(FxRuntime *rt, int canceled) {
    FxFetchBridge *b = &rt->fetch;
    pthread_mutex_lock(&b->mu);
    if (b->state != 0) {
        b->retired = 1;
        b->canceled = canceled;
        b->finished = 1;
        fetch_bridge_clear_request(b);
        fetch_bridge_clear_chunks(b);
        pthread_cond_broadcast(&b->cv);
    }
    pthread_mutex_unlock(&b->mu);
    wake_ready(rt);
}

static int fetch_operation(FxRuntime *rt, uint32_t handle, int op,
                           int status, int32_t retry_after,
                           const uint8_t *data, size_t len) {
    FxFetchBridge *b = &rt->fetch;
    int result = 0; /* 0 stale, 1 applied, 2 backpressure */
    pthread_mutex_lock(&b->mu);
    if (b->state == 2 && b->handle == handle && !b->retired && !b->finished && !b->failed) {
        if (op == 1 || op == 2) { /* start response / start with retry-after */
            b->status = status;
            b->retry_after = retry_after;
            if (status >= 200 && status < 300) b->consumed = 1;
            b->state = 2;
            result = 1;
        } else if (op == 3) { /* push chunk */
            if (b->resp_bytes + len > FX_RESP_CAP) {
                result = 2;
            } else {
                FxChunk *c = (FxChunk *)malloc(sizeof(FxChunk));
                uint8_t *copy = len ? (uint8_t *)malloc(len) : NULL;
                if (!c || (len && !copy)) {
                    free(c);
                    free(copy);
                    result = 2;
                } else {
                    if (len) memcpy(copy, data, len);
                    c->data = copy;
                    c->len = len;
                    c->next = NULL;
                    if (b->chunks_tail) b->chunks_tail->next = c;
                    else b->chunks_head = c;
                    b->chunks_tail = c;
                    b->resp_bytes += len;
                    b->consumed = 1;
                    result = 1;
                }
            }
        } else if (op == 4 || op == 5) { /* finish / fail */
            if (op == 4) b->consumed = 1;
            else b->failed = 1;
            b->finished = 1;
            result = 1;
        }
        if (result) {
            pthread_cond_broadcast(&b->cv);
            if (b->consumed) wake_ready(rt);
        }
    }
    pthread_mutex_unlock(&b->mu);
    return result;
}

/* ------------------------------------------------------------------------- */
/* Runtime lifecycle                                                          */
/* ------------------------------------------------------------------------- */

static void rt_send(FxRuntime *rt, const char *line) {
    queue_write(rt, &rt->output, (const uint8_t *)line, strlen(line));
}

static void rt_send_json_result(FxRuntime *rt, long long id, const char *result_json) {
    char buf[8192];
    int n = snprintf(buf, sizeof(buf), "{\"jsonrpc\":\"2.0\",\"id\":%lld,\"result\":%s}\n", id, result_json);
    if (n > 0) rt_send(rt, buf);
}

static void rt_send_json_error(FxRuntime *rt, long long id, int code, const char *message) {
    char buf[512];
    int n = snprintf(buf, sizeof(buf), "{\"jsonrpc\":\"2.0\",\"id\":%lld,\"error\":{\"code\":%d,\"message\":\"%s\"}}\n", id, code, message);
    if (n > 0) rt_send(rt, buf);
}

static void rt_send_update(FxRuntime *rt, const char *session_id, const char *text) {
    char buf[8192];
    char esc[4096];
    size_t pos = json_append_escaped(esc, sizeof(esc), 0, text);
    esc[pos] = '\0';
    snprintf(buf, sizeof(buf),
             "{\"jsonrpc\":\"2.0\",\"method\":\"session/update\",\"params\":{\"sessionId\":\"%s\",\"update\":{\"sessionUpdate\":\"agent_message_chunk\",\"content\":{\"type\":\"text\",\"text\":\"%s\"}}}}\n",
             session_id, esc);
    rt_send(rt, buf);
}

typedef struct {
    FxRuntime *rt;
    long long id;
    char session_id[128];
    char prompt[4096];
} FxPromptArgs;

/* Upstream sdk/NAPI.md: the native core runs the shared agent engine. The
 * Blood port links libfx_blood.so (fx_core_prompt), so route the turn there
 * whenever its own config/env has credentials; when the JS host supplied an
 * explicit apiKey and the environment has none, keep the host-owned fetch
 * bridge path below. */
static int core_prompt_available(const FxRuntime *rt) {
    const char *env_key = getenv("AI_GATEWAY_API_KEY");
    if (env_key && env_key[0]) return 1;
    const char *oidc = getenv("VERCEL_OIDC_TOKEN");
    if (oidc && oidc[0]) return 1;
    const char *gem = getenv("GEMINI_API_KEY");
    if (gem && gem[0]) return 1;
    if (!rt->api_key || !rt->api_key[0]) return 1;
    return 0;
}

static char *build_core_prompt_request(const FxRuntime *rt, const char *prompt, size_t *out_len) {
    size_t ws = rt->workspace ? strlen(rt->workspace) : 0;
    size_t prov = rt->provider ? strlen(rt->provider) : 0;
    size_t model = rt->model ? strlen(rt->model) : 0;
    size_t effort = rt->effort ? strlen(rt->effort) : 0;
    size_t cap = 2048 + strlen(prompt) * 6 + (ws + prov + model + effort + sizeof(rt->core_session_id)) * 6 + 512;
    char *req = (char *)malloc(cap);
    if (!req) return NULL;
    size_t pos = 0;
    pos += (size_t)snprintf(req + pos, cap - pos, "{\"prompt\":\"");
    pos = json_append_escaped(req, cap, pos, prompt);
    pos += (size_t)snprintf(req + pos, cap - pos, "\"");
    if (ws > 0) {
        pos += (size_t)snprintf(req + pos, cap - pos, ",\"workspace\":\"");
        pos = json_append_escaped(req, cap, pos, rt->workspace);
        pos += (size_t)snprintf(req + pos, cap - pos, "\"");
    }
    if (prov > 0) {
        pos += (size_t)snprintf(req + pos, cap - pos, ",\"provider\":\"");
        pos = json_append_escaped(req, cap, pos, rt->provider);
        pos += (size_t)snprintf(req + pos, cap - pos, "\"");
    }
    if (model > 0) {
        pos += (size_t)snprintf(req + pos, cap - pos, ",\"model\":\"");
        pos = json_append_escaped(req, cap, pos, rt->model);
        pos += (size_t)snprintf(req + pos, cap - pos, "\"");
    }
    if (effort > 0) {
        pos += (size_t)snprintf(req + pos, cap - pos, ",\"effort\":\"");
        pos = json_append_escaped(req, cap, pos, rt->effort);
        pos += (size_t)snprintf(req + pos, cap - pos, "\"");
    }
    if (rt->core_session_id[0]) {
        pos += (size_t)snprintf(req + pos, cap - pos, ",\"resume\":\"");
        pos = json_append_escaped(req, cap, pos, rt->core_session_id);
        pos += (size_t)snprintf(req + pos, cap - pos, "\"");
    }
    pos += (size_t)snprintf(req + pos, cap - pos, ",\"json_mode\":true,\"quiet\":true,\"interactive\":false}");
    *out_len = pos;
    return req;
}

static void send_text_chunks(FxRuntime *rt, const char *session_id, const char *text) {
    size_t len = strlen(text);
    size_t off = 0;
    while (off < len) {
        size_t take = len - off > 3000 ? 3000 : len - off;
        while (off + take < len && take > 1 && (((unsigned char)text[off + take]) & 0xC0) == 0x80) take--;
        char *chunk = (char *)malloc(take + 1);
        if (!chunk) return;
        memcpy(chunk, text + off, take);
        chunk[take] = '\0';
        rt_send_update(rt, session_id, chunk);
        free(chunk);
        off += take;
    }
}

static int core_prompt_turn(FxRuntime *rt, const char *session_id, const char *prompt,
                            char *result_json, size_t result_cap) {
    if (!core_prompt_available(rt)) return 0;
    if (rt->home && rt->home[0] && !getenv("FX_HOME")) {
        /* Process-wide; one-time when the host passed a custom home. */
        setenv("FX_HOME", rt->home, 0);
    }
    size_t req_len = 0;
    char *req = build_core_prompt_request(rt, prompt, &req_len);
    if (!req) return 0;
    size_t cap = 1u << 20;
    uint8_t *out = (uint8_t *)malloc(cap + 1);
    if (!out) { free(req); return 0; }
    int64_t n = fx_core_prompt((const uint8_t *)req, req_len, out, cap);
    if (n < 0 && (size_t)(-n) >= cap && (size_t)(-n) < (32u << 20)) {
        cap = (size_t)(-n);
        uint8_t *bigger = (uint8_t *)realloc(out, cap + 1);
        if (!bigger) { free(out); free(req); return 0; }
        out = bigger;
        n = fx_core_prompt((const uint8_t *)req, req_len, out, cap);
    }
    free(req);
    if (n <= 0) { free(out); return 0; }
    out[n] = '\0';
    const char *res = (const char *)out;
    if (res[0] != '{') { free(out); return 0; }
    size_t text_cap = (size_t)n + 1;
    char *final_text = (char *)calloc(1, text_cap);
    char *err = (char *)calloc(1, 2049);
    char core_sid[128] = {0};
    if (!final_text || !err) { free(final_text); free(err); free(out); return 0; }
    if (!json_get_string(res, "final_output", final_text, text_cap)) {
        (void)json_get_string(res, "output", final_text, text_cap);
    }
    (void)json_get_string(res, "error", err, 2049);
    if (err[0] && strstr(err, "prompt is required")) {
        free(final_text); free(err); free(out); return 0;
    }
    if (json_get_string(res, "session_id", core_sid, sizeof(core_sid)) && core_sid[0]) {
        snprintf(rt->core_session_id, sizeof(rt->core_session_id), "%s", core_sid);
    }
    long long exit_code = 0, in_tok = 0, out_tok = 0;
    (void)json_get_int(res, "exit_code", &exit_code);
    (void)json_get_int(res, "input_tokens", &in_tok);
    (void)json_get_int(res, "output_tokens", &out_tok);
    free(out);
    int canceled = 0;
    pthread_mutex_lock(&rt->fetch.mu);
    canceled = rt->core_cancel || rt->shutting_down;
    pthread_mutex_unlock(&rt->fetch.mu);
    if (!err[0] && exit_code == 0) {
        if (final_text[0]) send_text_chunks(rt, session_id, final_text);
        free(final_text); free(err);
        if (canceled) {
            snprintf(result_json, result_cap, "{\"stopReason\":\"cancelled\"}");
        } else {
            snprintf(result_json, result_cap,
                     "{\"stopReason\":\"end_turn\",\"usage\":{\"totalTokens\":%lld,\"inputTokens\":%lld,\"outputTokens\":%lld}}",
                     in_tok + out_tok, in_tok, out_tok);
        }
        return 1;
    }
    free(final_text);
    if (canceled) {
        free(err);
        snprintf(result_json, result_cap, "{\"stopReason\":\"cancelled\"}");
        return 1;
    }
    const char *msg = err[0] ? err : "core prompt failed";
    char esc[2048];
    size_t ep = json_append_escaped(esc, sizeof(esc), 0, msg);
    esc[ep] = '\0';
    snprintf(result_json, result_cap, "{\"stopReason\":\"error\",\"_meta\":{\"fx_error\":\"%s\"}}", esc);
    free(err);
    return 1;
}

static void *fx_prompt_thread(void *arg) {
    FxPromptArgs *a = (FxPromptArgs *)arg;
    FxRuntime *rt = a->rt;
    blood_thread_enter();

    {
        char core_result[512];
        if (core_prompt_turn(rt, a->session_id, a->prompt, core_result, sizeof(core_result))) {
            rt_send_json_result(rt, a->id, core_result);
            goto done;
        }
    }

    char body[8192];
    char content[4096];
    size_t pos = json_append_escaped(content, sizeof(content), 0, a->prompt);
    content[pos] = '\0';
    int n = snprintf(body, sizeof(body),
                     "{\"model\":\"%s\",\"messages\":[{\"role\":\"user\",\"content\":\"%s\"}],\"stream\":false}",
                     rt->model ? rt->model : "", content);
    if (n < 0 || (size_t)n >= sizeof(body)) body[0] = '\0';

    char headers[1024];
    size_t hp = snprintf(headers, sizeof(headers), "[{\"name\":\"content-type\",\"value\":\"application/json\"}");
    if (rt->api_key && rt->api_key[0]) {
        char key[512];
        size_t kp = json_append_escaped(key, sizeof(key), 0, rt->api_key);
        key[kp] = '\0';
        hp += (size_t)snprintf(headers + hp, sizeof(headers) - hp,
                               ",{\"name\":\"authorization\",\"value\":\"Bearer %s\"}", key);
    }
    hp += (size_t)snprintf(headers + hp, sizeof(headers) - hp, "]");

    char meta[4096];
    const char *url = (rt->gateway_url && rt->gateway_url[0]) ? rt->gateway_url : "https://ai-gateway.vercel.sh/v1/chat/completions";
    char url_esc[1024];
    size_t up = json_append_escaped(url_esc, sizeof(url_esc), 0, url);
    url_esc[up] = '\0';
    uint32_t handle = 0;
    /* Reserve the handle before publishing so metadata carries the exact id. */
    pthread_mutex_lock(&rt->fetch.mu);
    if (rt->fetch.state == 0 && !rt->shutting_down) {
        rt->fetch.handle = rt->fetch.next_handle++;
        if (rt->fetch.handle == 0) rt->fetch.handle = rt->fetch.next_handle++;
        rt->fetch.state = 1;
        rt->fetch.status = 0;
        rt->fetch.retry_after = -1;
        rt->fetch.consumed = 0;
        rt->fetch.finished = 0;
        rt->fetch.failed = 0;
        rt->fetch.retired = 0;
        rt->fetch.canceled = 0;
        handle = rt->fetch.handle;
    }
    pthread_mutex_unlock(&rt->fetch.mu);

    if (handle == 0) {
        rt_send_json_result(rt, a->id, "{\"stopReason\":\"cancelled\"}");
        goto done;
    }
    char headers_esc[2048];
    size_t he = json_append_escaped(headers_esc, sizeof(headers_esc), 0, headers);
    headers_esc[he] = '\0';
    snprintf(meta, sizeof(meta),
             "{\"handle\":%u,\"method\":\"POST\",\"url\":\"%s\",\"headers\":\"%s\"}",
             handle, url_esc, headers_esc);
    fetch_publish(rt, meta, strlen(meta), body, strlen(body));

    pthread_mutex_lock(&rt->fetch.mu);
    while (!rt->fetch.finished && !rt->shutting_down) pthread_cond_wait(&rt->fetch.cv, &rt->fetch.mu);
    int finished = rt->fetch.finished;
    int failed = rt->fetch.failed;
    int canceled = rt->fetch.canceled;
    int status = rt->fetch.status;
    size_t resp_len = rt->fetch.resp_bytes;
    uint8_t *resp = resp_len ? (uint8_t *)malloc(resp_len + 1) : NULL;
    size_t off = 0;
    FxChunk *c = rt->fetch.chunks_head;
    while (c && resp && off + c->len <= resp_len) {
        if (c->len) memcpy(resp + off, c->data, c->len);
        off += c->len;
        c = c->next;
    }
    if (resp) resp[off] = '\0';
    pthread_mutex_unlock(&rt->fetch.mu);

    if (finished && !failed && !canceled && status >= 200 && status < 300 && resp) {
        /* Prefer the Gateway chat-completions content field; fall back to raw text. */
        char extracted[4096];
        char *text = NULL;
        const char *p = json_value_after_key((const char *)resp, "content");
        if (p && *p == '"') {
            char tmp[4096];
            if (json_get_string((const char *)resp, "content", tmp, sizeof(tmp))) {
                size_t l = json_append_escaped(extracted, sizeof(extracted), 0, tmp);
                extracted[l] = '\0';
                text = extracted;
            }
        }
        if (!text) {
            size_t l = json_append_escaped(extracted, sizeof(extracted), 0, (const char *)resp);
            extracted[l] = '\0';
            text = extracted;
        }
        rt_send_update(rt, a->session_id, text);
        rt_send_json_result(rt, a->id, "{\"stopReason\":\"end_turn\"}");
    } else if (canceled) {
        rt_send_json_result(rt, a->id, "{\"stopReason\":\"cancelled\"}");
    } else {
        rt_send_json_result(rt, a->id, "{\"stopReason\":\"error\",\"_meta\":{\"fx_error\":\"host fetch failed\"}}");
    }
    free(resp);

done:
    pthread_mutex_lock(&rt->fetch.mu);
    rt->prompt_active = 0;
    pthread_cond_broadcast(&rt->fetch.cv);
    pthread_mutex_unlock(&rt->fetch.mu);
    blood_thread_leave();
    free(a);
    return NULL;
}

static void *fx_reader_thread(void *arg) {
    FxRuntime *rt = (FxRuntime *)arg;
    int entered = blood_thread_enter();
    if (entered != 0) {
        pthread_mutex_lock(&rt->fetch.mu);
        rt->exit_code = 1;
        rt->shutting_down = 1;
        pthread_mutex_unlock(&rt->fetch.mu);
        wake_ready(rt);
        return NULL;
    }
    char line[FX_LINE_MAX];
    while (queue_read_line(&rt->input, line, sizeof(line))) {
        long long id = -1;
        long long has_id = 0;
        char method[128] = {0};
        char session_id[128] = {0};
        char prompt[4096] = {0};
        has_id = json_get_int(line, "id", &id);
        json_get_string(line, "method", method, sizeof(method));
        json_get_string(line, "sessionId", session_id, sizeof(session_id));
        json_get_string(line, "prompt", prompt, sizeof(prompt));
        if (!prompt[0]) (void)json_get_string(line, "text", prompt, sizeof(prompt));
        if (!method[0] && has_id) continue; /* host response to libfx/tool_call */

        if (strcmp(method, "initialize") == 0) {
            rt_send_json_result(rt, id,
                "{\"protocolVersion\":1,\"capabilities\":{},\"agentInfo\":{\"name\":\"fx-blood-napi\",\"version\":\"0.0.21\"}}");
        } else if (strcmp(method, "session/new") == 0 || strcmp(method, "libfx/new") == 0) {
            char res[256];
            pthread_mutex_lock(&rt->fetch.mu);
            uint32_t n = ++rt->next_session_id;
            pthread_mutex_unlock(&rt->fetch.mu);
            snprintf(res, sizeof(res), "{\"sessionId\":\"sess_napi_%u\"}", n);
            rt_send_json_result(rt, id, res);
        } else if (strcmp(method, "session/cancel") == 0) {
            pthread_mutex_lock(&rt->fetch.mu);
            rt->core_cancel = 1;
            pthread_mutex_unlock(&rt->fetch.mu);
            fetch_abort(rt, 1);
            rt_send_json_result(rt, id, "null");
        } else if (strcmp(method, "session/prompt") == 0) {
            pthread_mutex_lock(&rt->fetch.mu);
            int busy = rt->prompt_active || rt->shutting_down;
            if (!busy) { rt->prompt_active = 1; rt->core_cancel = 0; }
            pthread_mutex_unlock(&rt->fetch.mu);
            if (busy) {
                rt_send_json_result(rt, id, "{\"stopReason\":\"error\",\"_meta\":{\"fx_error\":\"prompt already active\"}}");
            } else {
                FxPromptArgs *a = (FxPromptArgs *)calloc(1, sizeof(FxPromptArgs));
                if (!a) {
                    pthread_mutex_lock(&rt->fetch.mu);
                    rt->prompt_active = 0;
                    pthread_mutex_unlock(&rt->fetch.mu);
                    rt_send_json_result(rt, id, "{\"stopReason\":\"error\"}");
                } else {
                    a->rt = rt;
                    a->id = id;
                    snprintf(a->session_id, sizeof(a->session_id), "%s", session_id[0] ? session_id : "sess_napi_1");
                    snprintf(a->prompt, sizeof(a->prompt), "%s", prompt);
                    if (pthread_create(&rt->prompt_thread, NULL, fx_prompt_thread, a) != 0) {
                        pthread_mutex_lock(&rt->fetch.mu);
                        rt->prompt_active = 0;
                        pthread_mutex_unlock(&rt->fetch.mu);
                        free(a);
                        rt_send_json_result(rt, id, "{\"stopReason\":\"error\"}");
                    }
                }
            }
        } else if (strcmp(method, "_fx/session/history") == 0) {
            rt_send_json_result(rt, id, "{\"found\":true,\"items\":[]}");
        } else if (strcmp(method, "libfx/journal_open") == 0) {
            char res[512];
            snprintf(res, sizeof(res),
                     "{\"ok\":true,\"sessionId\":\"%s\",\"cursor\":\"0\",\"events\":[],\"checkpoint\":false,\"resumable\":false,\"journal_path\":\"\",\"turns\":[]}",
                     session_id[0] ? session_id : "");
            rt_send_json_result(rt, id, res);
        } else if (strcmp(method, "libfx/journal_images") == 0) {
            rt_send_json_result(rt, id, "{\"images\":[]}");
        } else if (strcmp(method, "session/checkpoint") == 0) {
            char cp[512];
            int cplen = snprintf(cp, sizeof(cp), "{\"sessionId\":\"%s\",\"checkpoint\":true}",
                                 session_id[0] ? session_id : "sess_napi_1");
            uint8_t *cp_copy = (uint8_t *)malloc((size_t)(cplen > 0 ? cplen : 0) + 1);
            if (cp_copy) {
                if (cplen > 0) memcpy(cp_copy, cp, (size_t)cplen);
                cp_copy[cplen > 0 ? cplen : 0] = '\0';
                pthread_mutex_lock(&rt->attach_mu);
                uint32_t out_id = ++rt->next_attach_id;
                if (rt->attach_count < FX_ATTACH_MAX_COUNT) {
                    FxAttachment *a = &rt->attachments[rt->attach_count++];
                    a->id = out_id;
                    a->data = cp_copy;
                    a->len = cplen > 0 ? (size_t)cplen : 0;
                    a->outbound = 1;
                    cp_copy = NULL;
                }
                pthread_mutex_unlock(&rt->attach_mu);
                free(cp_copy);
            }
            rt_send_json_result(rt, id, "{\"success\":true}");
        } else if (method[0] && has_id) {
            /* Upstream Method not found: -32601, never an empty result. */
            rt_send_json_error(rt, id, -32601, "Method not found");
        }
    }
    blood_thread_leave();
    pthread_mutex_lock(&rt->fetch.mu);
    rt->reader_exited = 1;
    rt->shutting_down = 1;
    pthread_cond_broadcast(&rt->fetch.cv);
    pthread_mutex_unlock(&rt->fetch.mu);
    wake_ready(rt);
    return NULL;
}

static void env_cleanup(void *arg);

static void rt_destroy(FxRuntime *rt, int in_env_cleanup) {
    if (!rt) return;
    if (rt->handle) {
        pthread_mutex_lock(&rt->handle->mu);
        if (rt->handle->runtime == rt) rt->handle->runtime = NULL;
        pthread_mutex_unlock(&rt->handle->mu);
        rt->handle = NULL;
    }
    pthread_mutex_lock(&rt->fetch.mu);
    rt->shutting_down = 1;
    pthread_cond_broadcast(&rt->fetch.cv);
    int started = rt->prompt_active;
    pthread_mutex_unlock(&rt->fetch.mu);
    if (started) fetch_abort(rt, 1);
    queue_close(&rt->input);
    queue_close(&rt->output);
    wake_ready(rt);
    pthread_join(rt->reader_thread, NULL);
    pthread_mutex_lock(&rt->fetch.mu);
    started = rt->prompt_active;
    pthread_mutex_unlock(&rt->fetch.mu);
    if (started) pthread_join(rt->prompt_thread, NULL);

    pthread_mutex_lock(&g_lock);
    if (rt->slot >= 0 && rt->slot < FX_MAX_RUNTIMES && g_slots[rt->slot] == rt) {
        g_slots[rt->slot] = NULL;
        if (g_env_count[rt->slot] > 0) g_env_count[rt->slot]--;
    }
    int remove_hook = 1;
    for (int i = 0; i < FX_MAX_RUNTIMES; i++) {
        if (g_slots[i] && g_slots[i]->env == rt->env) { remove_hook = 0; break; }
    }
    pthread_mutex_unlock(&g_lock);
    if (remove_hook && !in_env_cleanup && rt->env) {
        napi_remove_env_cleanup_hook(rt->env, env_cleanup, rt->env);
    }

    if (rt->ready[1] >= 0) close(rt->ready[1]);
    if (!rt->ready_taken && rt->ready[0] >= 0) close(rt->ready[0]);
    queue_free(&rt->input);
    queue_free(&rt->output);
    fetch_bridge_free(&rt->fetch);
    pthread_mutex_lock(&rt->attach_mu);
    for (size_t i = 0; i < rt->attach_count; i++) free(rt->attachments[i].data);
    pthread_mutex_unlock(&rt->attach_mu);
    pthread_mutex_destroy(&rt->attach_mu);
    free(rt->gateway_url);
    free(rt->api_key);
    free(rt->provider);
    free(rt->model);
    free(rt->effort);
    free(rt->home);
    free(rt->workspace);
    free(rt);
}



static void env_cleanup(void *arg) {
    napi_env env = (napi_env)arg;
    pthread_mutex_lock(&g_lock);
    FxRuntime *list[FX_MAX_RUNTIMES];
    int n = 0;
    for (int i = 0; i < FX_MAX_RUNTIMES; i++) {
        if (g_slots[i] && g_slots[i]->env == env) list[n++] = g_slots[i];
    }
    pthread_mutex_unlock(&g_lock);
    for (int i = 0; i < n; i++) rt_destroy(list[i], 1);
}

/* ------------------------------------------------------------------------- */
/* Branded handle wrappers                                                    */
/* ------------------------------------------------------------------------- */

static const napi_type_tag FX_HANDLE_TAG = {
    0x6678626c6f6f6421ULL, 0x6e61706976340000ULL
};



static void handle_free(FxHandle *h) {
    if (!h) return;
    FxRuntime *rt = NULL;
    pthread_mutex_lock(&h->mu);
    rt = h->runtime;
    h->runtime = NULL;
    pthread_mutex_unlock(&h->mu);
    pthread_mutex_destroy(&h->mu);
    free(h);
    if (rt) rt_destroy(rt, 0);
}

static void handle_finalize(napi_env env, void *data, void *hint) {
    (void)env; (void)hint;
    handle_free((FxHandle *)data);
}

/* Returns the runtime with the handle lock held, or NULL with an exception set.
   Caller MUST call pthread_mutex_unlock(&h->mu) when non-NULL. */
static FxRuntime *handle_lock(napi_env env, napi_callback_info info, FxHandle **out_h) {
    size_t argc = 1;
    napi_value argv[1];
    if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc < 1) {
        napi_throw_type_error(env, NULL, "expected a native core handle");
        return NULL;
    }
    bool branded = false;
    if (napi_check_object_type_tag(env, argv[0], &FX_HANDLE_TAG, &branded) != napi_ok || !branded) {
        napi_throw_type_error(env, NULL, "invalid native core handle");
        return NULL;
    }
    FxHandle *h = NULL;
    if (napi_unwrap(env, argv[0], (void **)&h) != napi_ok || !h) {
        napi_throw_type_error(env, NULL, "invalid native core handle");
        return NULL;
    }
    pthread_mutex_lock(&h->mu);
    if (!h->runtime) {
        pthread_mutex_unlock(&h->mu);
        napi_throw_error(env, "LIBFX_NATIVE_CLOSED", "native runtime is closed");
        return NULL;
    }
    if (out_h) *out_h = h;
    return h->runtime;
}

static napi_value js_uint32(napi_env env, uint32_t v) {
    napi_value out = NULL;
    napi_create_uint32(env, v, &out);
    return out;
}

static napi_value js_int32(napi_env env, int32_t v) {
    napi_value out = NULL;
    napi_create_int32(env, v, &out);
    return out;
}

static napi_value js_buffer_copy(napi_env env, const uint8_t *data, size_t len) {
    napi_value out = NULL;
    if (napi_create_buffer_copy(env, len, data, NULL, &out) != napi_ok) {
        napi_throw_error(env, NULL, "out of memory");
        return NULL;
    }
    return out;
}

static int get_arg_uint32(napi_env env, napi_value v, uint32_t *out) {
    uint32_t tmp = 0;
    if (napi_get_value_uint32(env, v, &tmp) != napi_ok) {
        napi_throw_type_error(env, NULL, "expected a uint32 argument");
        return 0;
    }
    *out = tmp;
    return 1;
}

/* Attachment ids are strictly positive uint32 values (sdk/NAPI.md): reject
 * coercions such as -1, 0, 4294967296, NaN and non-integer numbers. */
static int get_arg_positive_uint32(napi_env env, napi_value v, uint32_t *out) {
    napi_valuetype t = napi_undefined;
    double d = 0.0;
    if (napi_typeof(env, v, &t) != napi_ok || t != napi_number ||
        napi_get_value_double(env, v, &d) != napi_ok ||
        !isfinite(d) || floor(d) != d || d < 1.0 || d > 4294967295.0) {
        napi_throw_type_error(env, NULL, "expected a positive uint32 attachment id");
        return 0;
    }
    *out = (uint32_t)d;
    return 1;
}

static int get_arg_int32(napi_env env, napi_value v, int32_t *out) {
    int32_t tmp = 0;
    if (napi_get_value_int32(env, v, &tmp) != napi_ok) {
        napi_throw_type_error(env, NULL, "expected an int32 argument");
        return 0;
    }
    *out = tmp;
    return 1;
}

/* Extract a contiguous byte view from a Node Buffer or TypedArray. */
static int get_arg_bytes(napi_env env, napi_value v, const uint8_t **data, size_t *len) {
    bool is_buf = false;
    if (napi_is_buffer(env, v, &is_buf) != napi_ok) return 0;
    if (is_buf) {
        void *ptr = NULL;
        size_t n = 0;
        if (napi_get_buffer_info(env, v, &ptr, &n) != napi_ok) return 0;
        *data = (const uint8_t *)ptr;
        *len = n;
        return 1;
    }
    bool is_view = false;
    if (napi_is_typedarray(env, v, &is_view) != napi_ok || !is_view) {
        napi_throw_type_error(env, NULL, "expected a Buffer or Uint8Array");
        return 0;
    }
    napi_typedarray_type type;
    size_t byte_length = 0, byte_offset = 0;
    napi_value arraybuffer = NULL;
    if (napi_get_typedarray_info(env, v, &type, &byte_length, (void **)data, &arraybuffer, &byte_offset) != napi_ok) return 0;
    if (type != napi_uint8_array && type != napi_uint8_clamped_array) {
        napi_throw_type_error(env, NULL, "expected a Uint8Array");
        return 0;
    }
    *len = byte_length;
    return 1;
}

static char *copy_opt_string(napi_env env, napi_value obj, const char *key, size_t max_len) {
    napi_value val = NULL;
    if (napi_get_named_property(env, obj, key, &val) != napi_ok) return NULL;
    napi_valuetype t;
    if (napi_typeof(env, val, &t) != napi_ok || t != napi_string) return NULL;
    size_t len = 0;
    if (napi_get_value_string_utf8(env, val, NULL, 0, &len) != napi_ok || len > max_len) return NULL;
    char *s = (char *)malloc(len + 1);
    if (!s) return NULL;
    if (napi_get_value_string_utf8(env, val, s, len + 1, &len) != napi_ok) { free(s); return NULL; }
    return s;
}

/* ------------------------------------------------------------------------- */
/* Existing C-ABI convenience exports                                         */
/* ------------------------------------------------------------------------- */

static napi_value call_out_fn(napi_env env, int64_t (*fn)(uint8_t *, size_t)) {
    size_t cap = FX_INITIAL_BUF;
    uint8_t *buf = (uint8_t *)malloc(cap);
    if (!buf) {
        napi_throw_error(env, NULL, "out of memory");
        return NULL;
    }
    int64_t n = fn(buf, cap);
    if (n < 0) {
        cap = (size_t)(-n) + 1;
        uint8_t *bigger = (uint8_t *)realloc(buf, cap);
        if (!bigger) {
            free(buf);
            napi_throw_error(env, NULL, "out of memory");
            return NULL;
        }
        buf = bigger;
        n = fn(buf, cap);
    }
    if (n < 0) n = 0;
    napi_value out;
    napi_create_string_utf8(env, (const char *)buf, (size_t)n, &out);
    free(buf);
    return out;
}

static napi_value call_req_out_fn(
    napi_env env,
    napi_callback_info info,
    int64_t (*fn)(const uint8_t *, size_t, uint8_t *, size_t)
) {
    size_t argc = 1;
    napi_value argv[1];
    napi_get_cb_info(env, info, &argc, argv, NULL, NULL);
    if (argc < 1) {
        napi_throw_type_error(env, NULL, "expected JSON string argument");
        return NULL;
    }
    size_t req_len = 0;
    napi_status st = napi_get_value_string_utf8(env, argv[0], NULL, 0, &req_len);
    if (st != napi_ok) {
        napi_throw_type_error(env, NULL, "argument must be a UTF-8 string");
        return NULL;
    }
    uint8_t *req_buf = (uint8_t *)malloc(req_len + 1);
    if (!req_buf) {
        napi_throw_error(env, NULL, "out of memory");
        return NULL;
    }
    napi_get_value_string_utf8(env, argv[0], (char *)req_buf, req_len + 1, &req_len);

    size_t cap = FX_INITIAL_BUF;
    uint8_t *out_buf = (uint8_t *)malloc(cap);
    if (!out_buf) {
        free(req_buf);
        napi_throw_error(env, NULL, "out of memory");
        return NULL;
    }
    int64_t n = fn(req_buf, req_len, out_buf, cap);
    if (n < 0) {
        cap = (size_t)(-n) + 1;
        uint8_t *bigger = (uint8_t *)realloc(out_buf, cap);
        if (!bigger) {
            free(req_buf);
            free(out_buf);
            napi_throw_error(env, NULL, "out of memory");
            return NULL;
        }
        out_buf = bigger;
        n = fn(req_buf, req_len, out_buf, cap);
    }
    free(req_buf);
    if (n < 0) n = 0;
    napi_value out;
    napi_create_string_utf8(env, (const char *)out_buf, (size_t)n, &out);
    free(out_buf);
    return out;
}

static napi_value napi_api_version(napi_env env, napi_callback_info info) {
    (void)info;
    return js_uint32(env, fx_libfx_api_version());
}

static napi_value napi_sdk_api_version(napi_env env, napi_callback_info info) {
    (void)info;
    return js_uint32(env, fx_sdk_api_version());
}

static napi_value napi_version(napi_env env, napi_callback_info info) {
    (void)info;
    return call_out_fn(env, fx_version);
}

static napi_value napi_list_models(napi_env env, napi_callback_info info) {
    (void)info;
    return call_out_fn(env, fx_list_models);
}

static napi_value napi_sessions(napi_env env, napi_callback_info info) {
    (void)info;
    return call_out_fn(env, fx_core_sessions);
}

static napi_value napi_tool_names(napi_env env, napi_callback_info info) {
    (void)info;
    return call_out_fn(env, fx_core_tool_names);
}

static napi_value napi_config_json(napi_env env, napi_callback_info info) {
    (void)info;
    return call_out_fn(env, fx_core_config_json);
}

static napi_value napi_last_error(napi_env env, napi_callback_info info) {
    (void)info;
    return call_out_fn(env, fx_core_last_error);
}

static napi_value napi_core_prompt(napi_env env, napi_callback_info info) {
    return call_req_out_fn(env, info, fx_core_prompt);
}

static napi_value napi_core_chat(napi_env env, napi_callback_info info) {
    return call_req_out_fn(env, info, fx_core_chat);
}

/* ------------------------------------------------------------------------- */
/* N-API v4 core ABI exports                                                  */
/* ------------------------------------------------------------------------- */

static int valid_gateway_url(const char *url) {
    if (!url || !url[0]) return 1; /* default is used */
    return strncmp(url, "https://", 8) == 0 || strncmp(url, "http://127.0.0.1", 16) == 0 ||
           strncmp(url, "http://localhost", 16) == 0 || strncmp(url, "http://[::1]", 12) == 0;
}

static napi_value napi_create_core(napi_env env, napi_callback_info info) {
    if (!g_signal_ignored) {
        signal(SIGPIPE, SIG_IGN);
        g_signal_ignored = 1;
    }
    size_t argc = 1;
    napi_value argv[1];
    if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc < 1) {
        napi_throw_type_error(env, NULL, "createCore(options) requires an options object");
        return NULL;
    }
    napi_valuetype t;
    if (napi_typeof(env, argv[0], &t) != napi_ok || t != napi_object) {
        napi_throw_type_error(env, NULL, "createCore(options) requires an options object");
        return NULL;
    }
    char *gateway_url = copy_opt_string(env, argv[0], "gatewayChatUrl", 2048);
    char *api_key = copy_opt_string(env, argv[0], "apiKey", 2048);
    char *provider = copy_opt_string(env, argv[0], "provider", 128);
    char *model = copy_opt_string(env, argv[0], "model", 256);
    char *effort = copy_opt_string(env, argv[0], "effort", 64);
    char *home = copy_opt_string(env, argv[0], "home", 4096);
    char *workspace = copy_opt_string(env, argv[0], "workspaceRoot", 4096);
    if (!valid_gateway_url(gateway_url)) {
        free(gateway_url); free(api_key); free(provider); free(model);
        free(effort); free(home); free(workspace);
        napi_throw_error(env, "LIBFX_NATIVE_INVALID_OPTION", "gatewayChatUrl must use https or loopback http");
        return NULL;
    }

    pthread_mutex_lock(&g_lock);
    int slot = -1;
    for (int i = 0; i < FX_MAX_RUNTIMES; i++) {
        if (!g_slots[i]) { slot = i; break; }
    }
    if (slot >= 0) {
        int first = (g_env_count[slot] == 0);
        g_slots[slot] = (FxRuntime *)1; /* reserve */
        if (first) {
            g_envs[slot] = env;
            g_env_count[slot] = 1;
        } else {
            for (int i = 0; i < FX_MAX_RUNTIMES; i++) {
                if (g_envs[i] == env && g_slots[i] != NULL) { g_env_count[slot]++; break; }
            }
        }
    }
    pthread_mutex_unlock(&g_lock);
    if (slot < 0) {
        free(gateway_url); free(api_key); free(provider); free(model);
        free(effort); free(home); free(workspace);
        napi_throw_error(env, "LIBFX_NATIVE_SLOTS_EXHAUSTED", "maximum native runtime slots reached");
        return NULL;
    }

    FxRuntime *rt = (FxRuntime *)calloc(1, sizeof(FxRuntime));
    if (!rt) goto oom;
    rt->env = env;
    rt->slot = slot;
    rt->ready[0] = rt->ready[1] = -1;
    rt->gateway_url = gateway_url;
    rt->api_key = api_key;
    rt->provider = provider;
    rt->model = model;
    rt->effort = effort;
    rt->home = home;
    rt->workspace = workspace;
    gateway_url = api_key = provider = model = effort = home = workspace = NULL;

    if (socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, rt->ready) != 0) goto oom;
    int flags = fcntl(rt->ready[0], F_GETFL, 0);
    if (flags >= 0) fcntl(rt->ready[0], F_SETFL, flags | O_NONBLOCK);
    flags = fcntl(rt->ready[1], F_GETFL, 0);
    if (flags >= 0) fcntl(rt->ready[1], F_SETFL, flags | O_NONBLOCK);

    fetch_bridge_init(&rt->fetch);
    if (pthread_mutex_init(&rt->attach_mu, NULL) != 0) goto oom;
    if (queue_init(&rt->input, FX_INPUT_CAP) != 0) goto oom;
    if (queue_init(&rt->output, FX_OUTPUT_CAP) != 0) goto oom;
    pthread_mutex_lock(&g_lock);
    g_slots[slot] = rt;
    int first_for_env = (g_env_count[slot] == 1);
    for (int i = 0; i < FX_MAX_RUNTIMES; i++) {
        if (i != slot && g_slots[i] && g_envs[i] == env) { first_for_env = 0; break; }
    }
    pthread_mutex_unlock(&g_lock);
    if (first_for_env && napi_add_env_cleanup_hook(env, env_cleanup, env) != napi_ok) {
        pthread_mutex_lock(&g_lock);
        g_slots[slot] = NULL;
        g_env_count[slot] = 0;
        pthread_mutex_unlock(&g_lock);
        napi_throw_error(env, NULL, "could not register environment cleanup hook");
        rt_destroy(rt, 0);
        return NULL;
    }
    if (pthread_create(&rt->reader_thread, NULL, fx_reader_thread, rt) != 0) {
        rt_destroy(rt, 0);
        napi_throw_error(env, NULL, "could not start native core thread");
        return NULL;
    }

    FxHandle *h = (FxHandle *)calloc(1, sizeof(FxHandle));
    if (!h) {
        rt_destroy(rt, 0);
        napi_throw_error(env, NULL, "out of memory");
        return NULL;
    }
    pthread_mutex_init(&h->mu, NULL);
    h->runtime = rt;
    rt->handle = h;
    napi_value obj = NULL;
    if (napi_create_object(env, &obj) != napi_ok ||
        napi_type_tag_object(env, obj, &FX_HANDLE_TAG) != napi_ok ||
        napi_wrap(env, obj, h, handle_finalize, NULL, NULL) != napi_ok) {
        pthread_mutex_destroy(&h->mu);
        free(h);
        rt_destroy(rt, 0);
        napi_throw_error(env, NULL, "could not brand native core handle");
        return NULL;
    }
    return obj;

oom:
    pthread_mutex_lock(&g_lock);
    g_slots[slot] = NULL;
    g_env_count[slot] = 0;
    pthread_mutex_unlock(&g_lock);
    if (rt) {
        if (rt->ready[0] >= 0) close(rt->ready[0]);
        if (rt->ready[1] >= 0) close(rt->ready[1]);
        free(rt->gateway_url); free(rt->api_key); free(rt->provider);
        free(rt->model); free(rt->effort); free(rt->home); free(rt->workspace);
        free(rt);
    }
    free(gateway_url); free(api_key); free(provider); free(model);
    free(effort); free(home); free(workspace);
    napi_throw_error(env, NULL, "out of memory");
    return NULL;
}

static napi_value napi_take_core_ready_fd(napi_env env, napi_callback_info info) {
    FxHandle *h = NULL;
    FxRuntime *rt = handle_lock(env, info, &h);
    if (!rt) return NULL;
    napi_value out = NULL;
    if (rt->ready_taken || rt->ready[0] < 0) {
        pthread_mutex_unlock(&h->mu);
        napi_throw_error(env, "LIBFX_NATIVE_CLOSED", "readiness descriptor already transferred");
        return NULL;
    }
    rt->ready_taken = 1;
    int fd = rt->ready[0];
    rt->ready[0] = -1;
    pthread_mutex_unlock(&h->mu);
    napi_create_int32(env, fd, &out);
    return out;
}

static napi_value napi_write_core(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value argv[2];
    if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc < 2) {
        napi_throw_type_error(env, NULL, "writeCore(handle, buffer) requires two arguments");
        return NULL;
    }
    FxHandle *h = NULL;
    FxRuntime *rt = handle_lock(env, info, &h);
    if (!rt) return NULL;
    const uint8_t *data = NULL;
    size_t len = 0;
    int ok = get_arg_bytes(env, argv[1], &data, &len);
    if (ok) ok = queue_write(rt, &rt->input, data, len) == 0;
    pthread_mutex_unlock(&h->mu);
    bool pending = false;
    (void)napi_is_exception_pending(env, &pending);
    if (!ok && !pending) napi_throw_error(env, "LIBFX_NATIVE_CLOSED", "native core input is closed");
    return NULL;
}

static napi_value napi_close_core(napi_env env, napi_callback_info info) {
    FxHandle *h = NULL;
    FxRuntime *rt = handle_lock(env, info, &h);
    if (!rt) return NULL;
    queue_close(&rt->input);
    pthread_mutex_unlock(&h->mu);
    return NULL;
}

static napi_value napi_drain_core(napi_env env, napi_callback_info info) {
    FxHandle *h = NULL;
    FxRuntime *rt = handle_lock(env, info, &h);
    if (!rt) return NULL;
    uint8_t *buf = (uint8_t *)malloc(FX_DRAIN_MAX);
    if (!buf) {
        pthread_mutex_unlock(&h->mu);
        napi_throw_error(env, NULL, "out of memory");
        return NULL;
    }
    size_t n = queue_drain(&rt->output, buf, FX_DRAIN_MAX);
    pthread_mutex_unlock(&h->mu);
    napi_value out = js_buffer_copy(env, buf, n);
    free(buf);
    return out;
}

static napi_value napi_write_core_attachment(napi_env env, napi_callback_info info) {
    size_t argc = 3;
    napi_value argv[3];
    if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc < 3) {
        napi_throw_type_error(env, NULL, "writeCoreAttachment(handle, id, buffer) requires three arguments");
        return NULL;
    }
    uint32_t id = 0;
    if (!get_arg_positive_uint32(env, argv[1], &id)) return NULL;
    const uint8_t *data = NULL;
    size_t len = 0;
    if (!get_arg_bytes(env, argv[2], &data, &len)) return NULL;
    FxHandle *h = NULL;
    FxRuntime *rt = handle_lock(env, info, &h);
    if (!rt) return NULL;
    uint8_t *copy = len ? (uint8_t *)malloc(len) : NULL;
    if (len && !copy) {
        pthread_mutex_unlock(&h->mu);
        napi_throw_error(env, NULL, "out of memory");
        return NULL;
    }
    if (len) memcpy(copy, data, len);
    pthread_mutex_lock(&rt->attach_mu);
    int ok = rt->attach_count < FX_ATTACH_MAX_COUNT && rt->attach_bytes + len <= FX_ATTACH_MAX_BYTES;
    if (ok) {
        FxAttachment *a = &rt->attachments[rt->attach_count++];
        a->id = id;
        a->data = copy;
        a->len = len;
        a->outbound = 0;
        rt->attach_bytes += len;
        copy = NULL;
    }
    pthread_mutex_unlock(&rt->attach_mu);
    pthread_mutex_unlock(&h->mu);
    free(copy);
    if (!ok) napi_throw_error(env, "LIBFX_NATIVE_ATTACHMENT_FULL", "attachment table is full");
    return NULL;
}

static napi_value napi_take_core_attachment(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value argv[2];
    if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc < 2) {
        napi_throw_type_error(env, NULL, "takeCoreAttachment(handle, id) requires two arguments");
        return NULL;
    }
    uint32_t id = 0;
    if (!get_arg_positive_uint32(env, argv[1], &id)) return NULL;
    FxHandle *h = NULL;
    FxRuntime *rt = handle_lock(env, info, &h);
    if (!rt) return NULL;
    uint8_t *found = NULL;
    size_t found_len = 0;
    pthread_mutex_lock(&rt->attach_mu);
    for (size_t i = 0; i < rt->attach_count; i++) {
        if (rt->attachments[i].outbound && rt->attachments[i].id == id) {
            found = rt->attachments[i].data;
            found_len = rt->attachments[i].len;
            rt->attachments[i] = rt->attachments[--rt->attach_count];
            rt->attach_bytes -= found_len;
            break;
        }
    }
    pthread_mutex_unlock(&rt->attach_mu);
    pthread_mutex_unlock(&h->mu);
    if (!found) {
        napi_value null_val;
        napi_get_null(env, &null_val);
        return null_val;
    }
    napi_value out = js_buffer_copy(env, found, found_len);
    free(found);
    return out;
}

static napi_value napi_discard_core_attachments(napi_env env, napi_callback_info info) {
    FxHandle *h = NULL;
    FxRuntime *rt = handle_lock(env, info, &h);
    if (!rt) return NULL;
    pthread_mutex_lock(&rt->attach_mu);
    size_t i = 0;
    while (i < rt->attach_count) {
        if (!rt->attachments[i].outbound) {
            free(rt->attachments[i].data);
            rt->attach_bytes -= rt->attachments[i].len;
            rt->attachments[i] = rt->attachments[--rt->attach_count];
        } else i++;
    }
    pthread_mutex_unlock(&rt->attach_mu);
    pthread_mutex_unlock(&h->mu);
    return NULL;
}

static napi_value napi_take_core_fetch(napi_env env, napi_callback_info info) {
    FxHandle *h = NULL;
    FxRuntime *rt = handle_lock(env, info, &h);
    if (!rt) return NULL;
    FxFetchBridge *b = &rt->fetch;
    uint8_t *meta = NULL, *body = NULL;
    size_t meta_len = 0, body_len = 0;
    pthread_mutex_lock(&b->mu);
    if (b->state == 1) {
        b->state = 2;
        meta = b->request_meta;
        body = b->request_body;
        meta_len = b->request_meta_len;
        body_len = b->request_body_len;
        b->request_meta = NULL;
        b->request_body = NULL;
        b->request_meta_len = b->request_body_len = 0;
    }
    pthread_mutex_unlock(&b->mu);
    pthread_mutex_unlock(&h->mu);
    if (!meta) {
        napi_value null_val;
        napi_get_null(env, &null_val);
        return null_val;
    }
    napi_value obj = NULL;
    napi_create_object(env, &obj);
    napi_value req = js_buffer_copy(env, meta, meta_len);
    napi_value bod = js_buffer_copy(env, body, body_len);
    napi_set_named_property(env, obj, "request", req);
    napi_set_named_property(env, obj, "body", bod);
    free(meta);
    free(body);
    return obj;
}

static napi_value napi_core_fetch_active(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value argv[2];
    if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc < 2) {
        napi_throw_type_error(env, NULL, "coreFetchActive(handle, fetchHandle) requires two arguments");
        return NULL;
    }
    uint32_t fh = 0;
    if (!get_arg_uint32(env, argv[1], &fh)) return NULL;
    FxHandle *h = NULL;
    FxRuntime *rt = handle_lock(env, info, &h);
    if (!rt) return NULL;
    FxFetchBridge *b = &rt->fetch;
    pthread_mutex_lock(&b->mu);
    int active = b->state == 2 && b->handle == fh && !b->retired && !b->finished && !b->failed;
    pthread_mutex_unlock(&b->mu);
    pthread_mutex_unlock(&h->mu);
    napi_value out;
    napi_get_boolean(env, active ? true : false, &out);
    return out;
}

static napi_value napi_core_fetch_disposition(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value argv[2];
    if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc < 2) {
        napi_throw_type_error(env, NULL, "coreFetchDisposition(handle, fetchHandle) requires two arguments");
        return NULL;
    }
    uint32_t fh = 0;
    if (!get_arg_uint32(env, argv[1], &fh)) return NULL;
    FxHandle *h = NULL;
    FxRuntime *rt = handle_lock(env, info, &h);
    if (!rt) return NULL;
    FxFetchBridge *b = &rt->fetch;
    pthread_mutex_lock(&b->mu);
    int disp = 0;
    if (b->handle == fh) {
        if (b->consumed) disp = 2;
        else if (b->state == 2 && !b->retired && !b->finished && !b->failed) disp = 1;
        else disp = 0;
    }
    pthread_mutex_unlock(&b->mu);
    pthread_mutex_unlock(&h->mu);
    return js_int32(env, disp);
}

static napi_value napi_start_core_fetch_response_impl(napi_env env, napi_callback_info info, int with_retry) {
    size_t argc = with_retry ? 4 : 3;
    napi_value argv[4];
    if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc < (with_retry ? 4u : 3u)) {
        napi_throw_type_error(env, NULL, "startCoreFetchResponse requires (handle, fetchHandle, status)");
        return NULL;
    }
    uint32_t fh = 0;
    int32_t status = 0, retry = -1;
    if (!get_arg_uint32(env, argv[1], &fh)) return NULL;
    if (!get_arg_int32(env, argv[2], &status)) return NULL;
    if (with_retry && !get_arg_int32(env, argv[3], &retry)) return NULL;
    FxHandle *h = NULL;
    FxRuntime *rt = handle_lock(env, info, &h);
    if (!rt) return NULL;
    int res = fetch_operation(rt, fh, with_retry ? 2 : 1, status, retry, NULL, 0);
    pthread_mutex_unlock(&h->mu);
    return js_uint32(env, (uint32_t)res);
}

static napi_value napi_start_core_fetch_response(napi_env env, napi_callback_info info) {
    return napi_start_core_fetch_response_impl(env, info, 0);
}

static napi_value napi_start_core_fetch_response_with_retry_after(napi_env env, napi_callback_info info) {
    return napi_start_core_fetch_response_impl(env, info, 1);
}

static napi_value napi_push_core_fetch_response(napi_env env, napi_callback_info info) {
    size_t argc = 3;
    napi_value argv[3];
    if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc < 3) {
        napi_throw_type_error(env, NULL, "pushCoreFetchResponse(handle, fetchHandle, buffer) requires three arguments");
        return NULL;
    }
    uint32_t fh = 0;
    const uint8_t *data = NULL;
    size_t len = 0;
    if (!get_arg_uint32(env, argv[1], &fh)) return NULL;
    if (!get_arg_bytes(env, argv[2], &data, &len)) return NULL;
    FxHandle *h = NULL;
    FxRuntime *rt = handle_lock(env, info, &h);
    if (!rt) return NULL;
    int res = fetch_operation(rt, fh, 3, 0, -1, data, len);
    pthread_mutex_unlock(&h->mu);
    return js_uint32(env, (uint32_t)res);
}

static napi_value napi_finish_core_fetch(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value argv[2];
    if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc < 2) {
        napi_throw_type_error(env, NULL, "finishCoreFetch(handle, fetchHandle) requires two arguments");
        return NULL;
    }
    uint32_t fh = 0;
    if (!get_arg_uint32(env, argv[1], &fh)) return NULL;
    FxHandle *h = NULL;
    FxRuntime *rt = handle_lock(env, info, &h);
    if (!rt) return NULL;
    int res = fetch_operation(rt, fh, 4, 0, -1, NULL, 0);
    pthread_mutex_unlock(&h->mu);
    return js_uint32(env, (uint32_t)res);
}

static napi_value napi_fail_core_fetch(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value argv[2];
    if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc < 2) {
        napi_throw_type_error(env, NULL, "failCoreFetch(handle, fetchHandle) requires two arguments");
        return NULL;
    }
    uint32_t fh = 0;
    if (!get_arg_uint32(env, argv[1], &fh)) return NULL;
    FxHandle *h = NULL;
    FxRuntime *rt = handle_lock(env, info, &h);
    if (!rt) return NULL;
    int res = fetch_operation(rt, fh, 5, 0, -1, NULL, 0);
    pthread_mutex_unlock(&h->mu);
    return js_uint32(env, (uint32_t)res);
}

static napi_value napi_abort_core_fetch(napi_env env, napi_callback_info info) {
    FxHandle *h = NULL;
    FxRuntime *rt = handle_lock(env, info, &h);
    if (!rt) return NULL;
    fetch_abort(rt, 0);
    pthread_mutex_unlock(&h->mu);
    return NULL;
}

static napi_value napi_core_exited(napi_env env, napi_callback_info info) {
    FxHandle *h = NULL;
    FxRuntime *rt = handle_lock(env, info, &h);
    if (!rt) return NULL;
    pthread_mutex_lock(&rt->fetch.mu);
    int exited = rt->reader_exited;
    pthread_mutex_unlock(&rt->fetch.mu);
    pthread_mutex_unlock(&h->mu);
    napi_value out;
    napi_get_boolean(env, exited ? true : false, &out);
    return out;
}

static napi_value napi_core_exit_code(napi_env env, napi_callback_info info) {
    FxHandle *h = NULL;
    FxRuntime *rt = handle_lock(env, info, &h);
    if (!rt) return NULL;
    pthread_mutex_lock(&rt->fetch.mu);
    int code = rt->exit_code;
    pthread_mutex_unlock(&rt->fetch.mu);
    pthread_mutex_unlock(&h->mu);
    return js_int32(env, code);
}

static napi_value napi_destroy_core(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value argv[1];
    if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc < 1) {
        napi_throw_type_error(env, NULL, "expected a native core handle");
        return NULL;
    }
    bool branded = false;
    if (napi_check_object_type_tag(env, argv[0], &FX_HANDLE_TAG, &branded) != napi_ok || !branded) {
        napi_throw_type_error(env, NULL, "invalid native core handle");
        return NULL;
    }
    FxHandle *h = NULL;
    if (napi_unwrap(env, argv[0], (void **)&h) != napi_ok || !h) {
        napi_throw_type_error(env, NULL, "invalid native core handle");
        return NULL;
    }
    FxRuntime *rt = NULL;
    pthread_mutex_lock(&h->mu);
    rt = h->runtime;
    h->runtime = NULL;
    pthread_mutex_unlock(&h->mu);
    if (rt) rt_destroy(rt, 0); /* repeated destruction is harmless */
    return NULL;
}

/* ------------------------------------------------------------------------- */
/* Module registration                                                        */
/* ------------------------------------------------------------------------- */

static napi_value init(napi_env env, napi_value exports) {
    napi_value abi_version, cap_true;
    if (napi_create_uint32(env, FX_LIBFX_ABI_VERSION, &abi_version) != napi_ok ||
        napi_get_boolean(env, true, &cap_true) != napi_ok) return NULL;
    const char *capabilities[] = {
        "supportsUltrafast", "supportsCodex", "supportsGrok",
        "supportsGoogle", "supportsGooglePlan", "supportsConfiguredProvider",
    };
    for (size_t i = 0; i < sizeof(capabilities) / sizeof(capabilities[0]); i++) {
        if (napi_set_named_property(env, exports, capabilities[i], cap_true) != napi_ok) return NULL;
    }
    if (napi_set_named_property(env, exports, "libfxApiVersion", abi_version) != napi_ok) return NULL;
    /* Upstream `src/napi_core_main.zig:1605-1651` exports every function with
       `napi_set_named_property`, which creates enumerable properties. Use
       `napi_enumerable` here so `Object.keys(require(...))` exposes the full
       v4 ABI (sdk/NAPI.md lines 81-115) exactly like the Zig addon. */
    napi_property_descriptor descs[] = {
        /* Existing C-ABI convenience exports. */
        { "apiVersion", NULL, napi_api_version, NULL, NULL, NULL, napi_enumerable, NULL },
        { "sdkApiVersion", NULL, napi_sdk_api_version, NULL, NULL, NULL, napi_enumerable, NULL },
        { "version", NULL, napi_version, NULL, NULL, NULL, napi_enumerable, NULL },
        { "listModels", NULL, napi_list_models, NULL, NULL, NULL, napi_enumerable, NULL },
        { "sessions", NULL, napi_sessions, NULL, NULL, NULL, napi_enumerable, NULL },
        { "toolNames", NULL, napi_tool_names, NULL, NULL, NULL, napi_enumerable, NULL },
        { "configJson", NULL, napi_config_json, NULL, NULL, NULL, napi_enumerable, NULL },
        { "lastError", NULL, napi_last_error, NULL, NULL, NULL, napi_enumerable, NULL },
        { "corePrompt", NULL, napi_core_prompt, NULL, NULL, NULL, napi_enumerable, NULL },
        { "coreChat", NULL, napi_core_chat, NULL, NULL, NULL, napi_enumerable, NULL },
        /* Full N-API v4 core ABI (sdk/NAPI.md lines 81-115). */
        { "libfxApiVersion", abi_version, NULL, NULL, NULL, NULL, napi_enumerable, NULL },
        { "createCore", NULL, napi_create_core, NULL, NULL, NULL, napi_enumerable, NULL },
        { "takeCoreReadyFd", NULL, napi_take_core_ready_fd, NULL, NULL, NULL, napi_enumerable, NULL },
        { "writeCore", NULL, napi_write_core, NULL, NULL, NULL, napi_enumerable, NULL },
        { "closeCore", NULL, napi_close_core, NULL, NULL, NULL, napi_enumerable, NULL },
        { "drainCore", NULL, napi_drain_core, NULL, NULL, NULL, napi_enumerable, NULL },
        { "writeCoreAttachment", NULL, napi_write_core_attachment, NULL, NULL, NULL, napi_enumerable, NULL },
        { "takeCoreAttachment", NULL, napi_take_core_attachment, NULL, NULL, NULL, napi_enumerable, NULL },
        { "discardCoreAttachments", NULL, napi_discard_core_attachments, NULL, NULL, NULL, napi_enumerable, NULL },
        { "takeCoreFetch", NULL, napi_take_core_fetch, NULL, NULL, NULL, napi_enumerable, NULL },
        { "coreFetchActive", NULL, napi_core_fetch_active, NULL, NULL, NULL, napi_enumerable, NULL },
        { "coreFetchDisposition", NULL, napi_core_fetch_disposition, NULL, NULL, NULL, napi_enumerable, NULL },
        { "startCoreFetchResponse", NULL, napi_start_core_fetch_response, NULL, NULL, NULL, napi_enumerable, NULL },
        { "startCoreFetchResponseWithRetryAfter", NULL, napi_start_core_fetch_response_with_retry_after, NULL, NULL, NULL, napi_enumerable, NULL },
        { "pushCoreFetchResponse", NULL, napi_push_core_fetch_response, NULL, NULL, NULL, napi_enumerable, NULL },
        { "finishCoreFetch", NULL, napi_finish_core_fetch, NULL, NULL, NULL, napi_enumerable, NULL },
        { "failCoreFetch", NULL, napi_fail_core_fetch, NULL, NULL, NULL, napi_enumerable, NULL },
        { "abortCoreFetch", NULL, napi_abort_core_fetch, NULL, NULL, NULL, napi_enumerable, NULL },
        { "coreExited", NULL, napi_core_exited, NULL, NULL, NULL, napi_enumerable, NULL },
        { "coreExitCode", NULL, napi_core_exit_code, NULL, NULL, NULL, napi_enumerable, NULL },
        { "destroyCore", NULL, napi_destroy_core, NULL, NULL, NULL, napi_enumerable, NULL },
    };
    napi_define_properties(env, exports, sizeof(descs) / sizeof(descs[0]), descs);
    return exports;
}

NAPI_MODULE(NODE_GYP_MODULE_NAME, init)
