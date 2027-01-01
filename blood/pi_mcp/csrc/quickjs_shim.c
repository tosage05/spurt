#ifndef _GNU_SOURCE
#define _GNU_SOURCE 1
#endif
// Native host for quickjs-wasi/quickjs.wasm via wasm3. Links QuickJS-WASI directly into the
// Spurt process and exposes the exact vm.ts/prelude bridge protocol to Blood (no Node process).
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include <math.h>
#include <time.h>
#include <sys/time.h>
#include <pthread.h>
#include "wasm3.h"
#include "m3_config.h"

#define ERR_NONE 0
#define FAIL_MSG 1
#define OK_MSG 2

typedef struct QEvent {
    int type; // 1 call tool,2 call global,3 output,4 done,5 crash,6 started,7 idle
    int ok;
    int64_t i1;
    int64_t i2;
    char *a;
    char *b;
    char *c;
    char *d;
    int has_c;
    struct QEvent *next;
} QEvent;

typedef struct QJSVm {
    IM3Environment env;
    IM3Runtime runtime;
    IM3Module module;
    IM3Function f_initialize, f_qjs_init2, f_set_mem_limit, f_set_max_stack, f_set_interrupt,
        f_new_string, f_new_number, f_new_host_fn, f_eval, f_call, f_get_prop, f_set_prop,
        f_is_exception, f_get_exception, f_new_error, f_free_value, f_dup_value,
        f_undefined, f_get_global, f_is_job_pending, f_exec_pending_job,
        f_get_string_len, f_free_cstring, f_new_object,
        f_is_undefined, f_is_number, f_is_string, f_is_bool, f_is_array, f_is_object,
        f_get_bool, f_get_float64, f_malloc, f_free, f_version, f_throw, f_is_function,
        f_qjs_get_string_len;
    uint8_t *wasm_bytes;
    size_t wasm_size;
    uint8_t *mem;
    size_t mem_size;
    int deterministic;
    uint64_t seed;
    double started_at_ms;
    double now_ms;
    int creating;
    uint32_t rng_state;
    uint64_t polls;
    uint64_t interrupt_budget;
    int exhausted;
    int timed_out;
    int stopped;
    int64_t timeout_ms;
    int64_t created_ns;
    int max_stack;
    int64_t memory_limit;
    int api_ptr;
    int bridge_ptr;
    int settle_ptr;
    int run_ptr;
    int stalled_ptr;
    int undefined_ptr;
    int true_ptr;
    int false_ptr;
    int global_ptr;
    int finished;
    volatile int *shared_stop;
    int64_t current_seq;
    int64_t issued;
    QEvent *head;
    QEvent *tail;
    char error[2048];
} QJSVm;

static void set_error(QJSVm *vm, const char *msg) {
    snprintf(vm->error, sizeof(vm->error), "%s", msg ? msg : "unknown error");
}

static void refresh_mem(QJSVm *vm) {
    size_t sz = 0;
    uint8_t *p = m3_GetMemory(vm->module, &sz, 0);
    vm->mem = p;
    vm->mem_size = sz;
}

static QEvent *push_event(QJSVm *vm, int type) {
    QEvent *e = (QEvent *)calloc(1, sizeof(QEvent));
    e->type = type;
    if (!vm->head) vm->head = vm->tail = e;
    else { vm->tail->next = e; vm->tail = e; }
    return e;
}

static char *dup_str(const char *s) {
    if (!s) return NULL;
    size_t n = strlen(s);
    char *o = (char *)malloc(n + 1);
    memcpy(o, s, n + 1);
    return o;
}

// ---- call helpers ----
static M3Result m3_call_i(QJSVm *vm, IM3Function f, int32_t *ret, int argc, const int32_t *args) {
    if (!f) return "missing export";
    const void *argptrs[8];
    for (int i = 0; i < argc; i++) argptrs[i] = &args[i];
    M3Result r = m3_Call(f, (uint32_t)argc, argptrs);
    if (r) return r;
    if (ret) {
        uint32_t rc = m3_GetRetCount(f);
        if (rc > 0) {
            const void *out[2] = { ret, ret ? ret + 1 : ret };
            r = m3_GetResults(f, 1, out);
        }
    }
    refresh_mem(vm);
    return r;
}

static int32_t call0(QJSVm *vm, IM3Function f) {
    int32_t ret = 0;
    M3Result r = m3_call_i(vm, f, &ret, 0, NULL);
    if (r) set_error(vm, r);
    return ret;
}
static int32_t call1(QJSVm *vm, IM3Function f, int32_t a) {
    int32_t ret = 0; int32_t args[1] = { a };
    M3Result r = m3_call_i(vm, f, &ret, 1, args);
    if (r) set_error(vm, r);
    return ret;
}
static int32_t call2(QJSVm *vm, IM3Function f, int32_t a, int32_t b) {
    int32_t ret = 0; int32_t args[2] = { a, b };
    M3Result r = m3_call_i(vm, f, &ret, 2, args);
    if (r) set_error(vm, r);
    return ret;
}
static int32_t call3(QJSVm *vm, IM3Function f, int32_t a, int32_t b, int32_t c) {
    int32_t ret = 0; int32_t args[3] = { a, b, c };
    M3Result r = m3_call_i(vm, f, &ret, 3, args);
    if (r) set_error(vm, r);
    return ret;
}
static int32_t call4(QJSVm *vm, IM3Function f, int32_t a, int32_t b, int32_t c, int32_t d) {
    int32_t ret = 0; int32_t args[4] = { a, b, c, d };
    M3Result r = m3_call_i(vm, f, &ret, 4, args);
    if (r) set_error(vm, r);
    return ret;
}

static int32_t wasm_malloc(QJSVm *vm, size_t n) {
    int32_t ret = call1(vm, vm->f_malloc, (int32_t)n);
    return ret;
}
static void wasm_free(QJSVm *vm, int32_t ptr) {
    if (ptr) call1(vm, vm->f_free, ptr);
}
static int32_t write_wasm_string_raw(QJSVm *vm, const char *s, size_t len) {
    int32_t ptr = wasm_malloc(vm, len + 1);
    if (!ptr) return 0;
    refresh_mem(vm);
    if (len) memcpy(vm->mem + ptr, s, len);
    vm->mem[ptr + len] = 0;
    return ptr;
}
static int32_t write_wasm_string(QJSVm *vm, const char *s) {
    if (!s) s = "";
    return write_wasm_string_raw(vm, s, strlen(s));
}

// JS_ToCStringLen style string read from a JSValue box pointer.
static char *js_value_to_string(QJSVm *vm, int32_t val_ptr) {
    if (!val_ptr) return dup_str("");
    if (call1(vm, vm->f_is_undefined, val_ptr)) return dup_str("undefined");
    int32_t lenPtr = wasm_malloc(vm, 4);
    if (!lenPtr) return dup_str("");
    int32_t cstr = call2(vm, vm->f_get_string_len, val_ptr, lenPtr);
    if (!cstr) { wasm_free(vm, lenPtr); return dup_str(""); }
    refresh_mem(vm);
    uint32_t len = 0;
    memcpy(&len, vm->mem + lenPtr, 4);
    char *out = (char *)malloc(len + 1);
    if (len) memcpy(out, vm->mem + cstr, len);
    out[len] = 0;
    wasm_free(vm, lenPtr);
    call1(vm, vm->f_free_cstring, cstr);
    return out;
}

static int js_is_string(QJSVm *vm, int32_t val_ptr) {
    return val_ptr && call1(vm, vm->f_is_string, val_ptr) != 0;
}
static double js_get_number(QJSVm *vm, int32_t val_ptr) {
    // returns float64 via m3_Call
    if (!vm->f_get_float64 || !val_ptr) return 0;
    int32_t args[1] = { val_ptr };
    const void *argptrs[1] = { &args[0] };
    if (m3_Call(vm->f_get_float64, 1, argptrs)) return 0;
    double ret = 0;
    const void *out[1] = { &ret };
    m3_GetResults(vm->f_get_float64, 1, out);
    refresh_mem(vm);
    return ret;
}
static int js_get_bool(QJSVm *vm, int32_t val_ptr) {
    return call1(vm, vm->f_get_bool, val_ptr) != 0;
}

// ---- WASI / env host imports ----
static const void *ret_i32(int32_t v, uint64_t *sp) {
    *(int32_t *)sp = v; return m3Err_none;
}
static int32_t rng_next(QJSVm *vm) {
    uint32_t s = vm->rng_state;
    s = s + 0x6d2b79f5u;
    vm->rng_state = s;
    uint32_t t = s;
    uint32_t v = (t ^ (t >> 15)) & 0xffffffffu;
    v = (v * (1u | t)) & 0xffffffffu;
    t = (t + (((v ^ (v >> 7)) & 0xffffffffu) * (61u | v))) & 0xffffffffu;
    v = (v ^ t) & 0xffffffffu;
    return (int32_t)((v ^ (v >> 14)) & 0xffffffffu);
}
static inline int32_t slot_i32(uint64_t *sp, int i) {
    int32_t v; memcpy(&v, (uint8_t *)(sp + i), 4); return v;
}
static inline int64_t slot_i64(uint64_t *sp, int i) {
    int64_t v; memcpy(&v, (uint8_t *)(sp + i), 8); return v;
}
static inline void ret_i32_slot(uint64_t *sp, int32_t v) {
    uint64_t z = (uint64_t)(uint32_t)v; memcpy(sp, &z, 8);
}
static inline void ret_i64_slot(uint64_t *sp, int64_t v) {
    uint64_t z = (uint64_t)v; memcpy(sp, &z, 8);
}
static const void *wasm_wasi_clock(IM3Runtime rt, IM3ImportContext ctx, uint64_t *sp, void *mem) {
    (void)ctx; (void)mem;
    QJSVm *vm = (QJSVm *)m3_GetUserData(rt);
    int32_t clockId = slot_i32(sp, 1);
    int32_t resultPtr = slot_i32(sp, 3);
    uint64_t ns = 0;
    if (vm->deterministic) {
        if (vm->creating) ns = (clockId == 0) ? (vm->seed + 1ULL) * 1000ULL : 0ULL;
        else if (clockId == 0) ns = (uint64_t)(int64_t)llround(vm->now_ms * 1000000.0);
        else ns = (uint64_t)(int64_t)llround((vm->now_ms - vm->started_at_ms) * 1000000.0);
    } else {
        struct timespec ts;
        clock_gettime(clockId == 0 ? CLOCK_REALTIME : CLOCK_MONOTONIC, &ts);
        ns = (uint64_t)ts.tv_sec * 1000000000ULL + (uint64_t)ts.tv_nsec;
    }
    refresh_mem(vm);
    memcpy(vm->mem + resultPtr, &ns, 8);
    ret_i32_slot(sp, 0);
    return m3Err_none;
}
static const void *wasm_wasi_fd_write(IM3Runtime rt, IM3ImportContext ctx, uint64_t *sp, void *mem) {
    (void)ctx; (void)mem;
    QJSVm *vm = (QJSVm *)m3_GetUserData(rt);
    int32_t iovsPtr = slot_i32(sp, 2);
    int32_t iovsLen = slot_i32(sp, 3);
    int32_t nwrittenPtr = slot_i32(sp, 4);
    uint32_t total = 0;
    refresh_mem(vm);
    for (int32_t i = 0; i < iovsLen; i++) {
        uint32_t len = 0;
        memcpy(&len, vm->mem + iovsPtr + i * 8 + 4, 4);
        total += len;
    }
    memcpy(vm->mem + nwrittenPtr, &total, 4);
    ret_i32_slot(sp, 0);
    return m3Err_none;
}
static const void *wasm_wasi_badf(IM3Runtime rt, IM3ImportContext ctx, uint64_t *sp, void *mem) {
    (void)rt; (void)ctx; (void)mem;
    ret_i32_slot(sp, 52); return m3Err_none;
}
static const void *wasm_wasi_fdstat(IM3Runtime rt, IM3ImportContext ctx, uint64_t *sp, void *mem) {
    (void)ctx; (void)mem;
    QJSVm *vm = (QJSVm *)m3_GetUserData(rt);
    int32_t fd = slot_i32(sp, 1), statPtr = slot_i32(sp, 2);
    refresh_mem(vm);
    memset(vm->mem + statPtr, 0, 24);
    if (fd == 1 || fd == 2) {
        vm->mem[statPtr] = 2;
        ret_i32_slot(sp, 0); return m3Err_none;
    }
    ret_i32_slot(sp, 8);
    return m3Err_none;
}
static const void *wasm_wasi_random_get(IM3Runtime rt, IM3ImportContext ctx, uint64_t *sp, void *mem) {
    (void)ctx; (void)mem;
    QJSVm *vm = (QJSVm *)m3_GetUserData(rt);
    int32_t bufPtr = slot_i32(sp, 1), bufLen = slot_i32(sp, 2);
    refresh_mem(vm);
    if (vm->deterministic) {
        for (int32_t i = 0; i < bufLen; i += 4) {
            uint32_t v = (uint32_t)rng_next(vm);
            for (int32_t b = 0; b < 4 && i + b < bufLen; b++) vm->mem[bufPtr + i + b] = (uint8_t)(v >> (b * 8));
        }
    } else {
        for (int32_t i = 0; i < bufLen; i++) vm->mem[bufPtr + i] = (uint8_t)(rand() & 0xff);
    }
    ret_i32_slot(sp, 0); return m3Err_none;
}
static void check_timeout(QJSVm *vm) {
    if (vm->shared_stop && __atomic_load_n(vm->shared_stop, __ATOMIC_RELAXED) != 0) { vm->stopped = 1; vm->finished = 1; return; }
    if (vm->timeout_ms <= 0 || vm->timed_out) return;
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    int64_t now_ns = (int64_t)ts.tv_sec * 1000000000LL + ts.tv_nsec;
    if (now_ns - vm->created_ns > vm->timeout_ms * 1000000LL) { vm->timed_out = 1; vm->exhausted = 1; }
}
static const void *wasm_host_interrupt(IM3Runtime rt, IM3ImportContext ctx, uint64_t *sp, void *mem) {
    (void)ctx; (void)mem;
    QJSVm *vm = (QJSVm *)m3_GetUserData(rt);
    int r = 0;
    if (vm->stopped || vm->exhausted) r = 1;
    else {
        vm->polls++;
        if (vm->interrupt_budget > 0 && vm->polls > vm->interrupt_budget) { vm->exhausted = 1; r = 1; }
        if (!r && (vm->polls & 15) == 0) {
            check_timeout(vm);
            if (vm->timed_out) r = 1;
        }
    }
    ret_i32_slot(sp, r);
    return m3Err_none;
}
static const void *wasm_host_timezone(IM3Runtime rt, IM3ImportContext ctx, uint64_t *sp, void *mem) {
    (void)ctx; (void)mem;
    QJSVm *vm = (QJSVm *)m3_GetUserData(rt);
    int32_t secs = 0;
    if (!vm->deterministic) {
        int32_t hi = slot_i32(sp, 1);
        int32_t lo = slot_i32(sp, 2);
        int64_t t = ((int64_t)hi << 32) | (uint32_t)lo;
        time_t tt = (time_t)t;
        struct tm tmv;
        localtime_r(&tt, &tmv);
        secs = (int32_t)tmv.tm_gmtoff;
    }
    ret_i32_slot(sp, secs);
    return m3Err_none;
}
static const void *wasm_host_promise_rejection(IM3Runtime rt, IM3ImportContext ctx, uint64_t *sp, void *mem) {
    (void)ctx; (void)mem;
    QJSVm *vm = (QJSVm *)m3_GetUserData(rt);
    int32_t a = slot_i32(sp, 1), b = slot_i32(sp, 2);
    if (vm->f_free_value) {
        call1(vm, vm->f_free_value, a);
        call1(vm, vm->f_free_value, b);
    }
    return m3Err_none;
}
static const void *wasm_host_module_stub(IM3Runtime rt, IM3ImportContext ctx, uint64_t *sp, void *mem) {
    (void)rt; (void)ctx; (void)mem;
    ret_i32_slot(sp, 0);
    return m3Err_none;
}

// ---- bridge host function ----
static const void *wasm_host_call(IM3Runtime rt, IM3ImportContext ctx, uint64_t *sp, void *mem) {
    (void)ctx; (void)mem;
    QJSVm *vm = (QJSVm *)m3_GetUserData(rt);
    int32_t namePtr = slot_i32(sp, 1), nameLen = slot_i32(sp, 2), argc = slot_i32(sp, 4), argvPtr = slot_i32(sp, 5);
    refresh_mem(vm);
    char name[128];
    int nl = nameLen < 127 ? nameLen : 127;
    memcpy(name, vm->mem + namePtr, nl);
    name[nl] = 0;
    if (strcmp(name, "bridge") != 0) {
        ret_i32_slot(sp, call1(vm, vm->f_dup_value, vm->undefined_ptr));
        return m3Err_none;
    }
    int32_t argv[8];
    for (int i = 0; i < argc && i < 8; i++) memcpy(&argv[i], vm->mem + argvPtr + i * 4, 4);
    char *kind = js_value_to_string(vm, argc > 0 ? argv[0] : 0);
    if (strcmp(kind, "call") == 0 || strcmp(kind, "global") == 0) {
        QEvent *e = push_event(vm, strcmp(kind, "call") == 0 ? 1 : 2);
        double idn = js_get_number(vm, argc > 1 ? argv[1] : 0);
        e->i1 = (int64_t)idn;
        e->b = js_value_to_string(vm, argc > 2 ? argv[2] : 0);
        if (argc > 3 && argv[3] && !call1(vm, vm->f_is_undefined, argv[3])) {
            e->c = js_value_to_string(vm, argv[3]);
            e->has_c = 1;
        }
        vm->issued++;
    } else if (strcmp(kind, "output") == 0) {
        QEvent *e = push_event(vm, 3);
        e->a = js_value_to_string(vm, argc > 1 ? argv[1] : 0);
        e->b = js_value_to_string(vm, argc > 2 ? argv[2] : 0);
        if (argc > 3) e->c = js_value_to_string(vm, argv[3]);
    } else if (strcmp(kind, "done") == 0) {
        QEvent *e = push_event(vm, 4);
        int ok = argc > 1 ? js_get_bool(vm, argv[1]) : 0;
        e->ok = ok;
        if (argc > 2 && argv[2] && !call1(vm, vm->f_is_undefined, argv[2])) e->a = js_value_to_string(vm, argv[2]);
        if (argc > 3) e->b = js_value_to_string(vm, argv[3]);
        vm->finished = 1;
    }
    free(kind);
    ret_i32_slot(sp, call1(vm, vm->f_dup_value, vm->undefined_ptr));
    return m3Err_none;
}

static IM3Function find_fn(QJSVm *vm, const char *name) {
    IM3Function f = NULL;
    M3Result r = m3_FindFunction(&f, vm->runtime, name);
    if (r) { return NULL; }
    return f;
}

QJSVm *fxq_create(const uint8_t *wasm_path, size_t path_len, int deterministic, uint64_t seed, double started_at_ms,
                  int64_t memory_limit, int max_stack, int64_t interrupt_budget, int64_t timeout_ms) {
    char *path = (char *)malloc(path_len + 1);
    memcpy(path, wasm_path, path_len); path[path_len] = 0;
    FILE *fp = fopen(path, "rb");
    free(path);
    if (!fp) return NULL;
    fseek(fp, 0, SEEK_END); long sz = ftell(fp); fseek(fp, 0, SEEK_SET);
    uint8_t *bytes = (uint8_t *)malloc((size_t)sz);
    if (fread(bytes, 1, (size_t)sz, fp) != (size_t)sz) { fclose(fp); free(bytes); return NULL; }
    fclose(fp);

    QJSVm *vm = (QJSVm *)calloc(1, sizeof(QJSVm));
    vm->wasm_bytes = bytes; vm->wasm_size = (size_t)sz;
    vm->deterministic = deterministic;
    vm->seed = seed;
    vm->started_at_ms = started_at_ms;
    vm->now_ms = started_at_ms;
    vm->creating = deterministic ? 1 : 0;
    vm->rng_state = (uint32_t)(seed ^ 0x9e3779b9u);
    vm->interrupt_budget = (uint64_t)interrupt_budget;
    vm->timeout_ms = timeout_ms;
    { struct timespec ts; clock_gettime(CLOCK_MONOTONIC, &ts); vm->created_ns = (int64_t)ts.tv_sec * 1000000000LL + ts.tv_nsec; }
    vm->max_stack = max_stack;
    vm->memory_limit = memory_limit;

    vm->env = m3_NewEnvironment();
    if (!vm->env) { set_error(vm, "m3_NewEnvironment failed"); return vm; }
    vm->runtime = m3_NewRuntime(vm->env, 1024 * 1024, vm);
    if (!vm->runtime) { set_error(vm, "m3_NewRuntime failed"); return vm; }
    M3Result r = m3_ParseModule(vm->env, &vm->module, bytes, (uint32_t)sz);
    if (r) { set_error(vm, r); return vm; }
    r = m3_LoadModule(vm->runtime, vm->module);
    if (r) { set_error(vm, r); return vm; }
    refresh_mem(vm);

    m3_LinkRawFunction(vm->module, "env", "host_call", "i(iiiii)", &wasm_host_call);
    m3_LinkRawFunction(vm->module, "env", "host_interrupt", "i()", &wasm_host_interrupt);
    m3_LinkRawFunction(vm->module, "env", "host_promise_rejection", "v(iii)", &wasm_host_promise_rejection);
    m3_LinkRawFunction(vm->module, "env", "host_module_normalize", "i(ii)", &wasm_host_module_stub);
    m3_LinkRawFunction(vm->module, "env", "host_module_load", "i(ii)", &wasm_host_module_stub);
    m3_LinkRawFunction(vm->module, "env", "host_get_timezone_offset", "i(ii)", &wasm_host_timezone);
    m3_LinkRawFunction(vm->module, "wasi_snapshot_preview1", "clock_time_get", "i(iIi)", &wasm_wasi_clock);
    m3_LinkRawFunction(vm->module, "wasi_snapshot_preview1", "fd_write", "i(iiii)", &wasm_wasi_fd_write);
    m3_LinkRawFunction(vm->module, "wasi_snapshot_preview1", "fd_close", "i(i)", &wasm_wasi_badf);
    m3_LinkRawFunction(vm->module, "wasi_snapshot_preview1", "fd_fdstat_get", "i(ii)", &wasm_wasi_fdstat);
    m3_LinkRawFunction(vm->module, "wasi_snapshot_preview1", "fd_seek", "i(iIii)", &wasm_wasi_badf);
    m3_LinkRawFunction(vm->module, "wasi_snapshot_preview1", "random_get", "i(ii)", &wasm_wasi_random_get);

    vm->f_initialize = find_fn(vm, "_initialize");
    vm->f_qjs_init2 = find_fn(vm, "qjs_init2");
    vm->f_set_mem_limit = find_fn(vm, "qjs_set_memory_limit");
    vm->f_set_max_stack = find_fn(vm, "qjs_set_max_stack_size");
    vm->f_set_interrupt = find_fn(vm, "qjs_set_interrupt_handler");
    vm->f_new_string = find_fn(vm, "qjs_new_string");
    vm->f_new_number = find_fn(vm, "qjs_new_number");
    vm->f_new_host_fn = find_fn(vm, "qjs_new_host_function");
    vm->f_eval = find_fn(vm, "qjs_eval");
    vm->f_call = find_fn(vm, "qjs_call");
    vm->f_get_prop = find_fn(vm, "qjs_get_prop_string");
    vm->f_set_prop = find_fn(vm, "qjs_set_prop_string");
    vm->f_is_exception = find_fn(vm, "qjs_is_exception");
    vm->f_get_exception = find_fn(vm, "qjs_get_exception");
    vm->f_new_error = find_fn(vm, "qjs_new_error");
    vm->f_free_value = find_fn(vm, "qjs_free_value");
    vm->f_dup_value = find_fn(vm, "qjs_dup_value");
    vm->f_undefined = find_fn(vm, "qjs_get_undefined");
    vm->f_get_global = find_fn(vm, "qjs_get_global");
    vm->f_is_job_pending = find_fn(vm, "qjs_is_job_pending");
    vm->f_exec_pending_job = find_fn(vm, "qjs_execute_pending_job");
    vm->f_get_string_len = find_fn(vm, "qjs_get_string_len");
    vm->f_free_cstring = find_fn(vm, "qjs_free_cstring");
    vm->f_is_undefined = find_fn(vm, "qjs_is_undefined");
    vm->f_is_number = find_fn(vm, "qjs_is_number");
    vm->f_is_string = find_fn(vm, "qjs_is_string");
    vm->f_is_bool = find_fn(vm, "qjs_is_bool");
    vm->f_is_function = find_fn(vm, "qjs_is_function");
    vm->f_get_bool = find_fn(vm, "qjs_get_bool");
    vm->f_get_float64 = find_fn(vm, "qjs_get_float64");
    vm->f_malloc = find_fn(vm, "wasm_malloc");
    vm->f_free = find_fn(vm, "wasm_free");
    vm->f_version = find_fn(vm, "qjs_get_quickjs_version");
    vm->f_throw = find_fn(vm, "qjs_throw");

    call0(vm, vm->f_initialize);
    int32_t intrinsics = deterministic ? (int32_t)(0xFFFFFFFFu & ~(1u << 9)) : -1;
    int32_t init_r = call1(vm, vm->f_qjs_init2, intrinsics);
    vm->creating = 0;
    if (init_r != 0) { set_error(vm, "Failed to initialize QuickJS runtime"); return vm; }
    if (memory_limit > 0) call1(vm, vm->f_set_mem_limit, (int32_t)memory_limit);
    if (max_stack > 0) call1(vm, vm->f_set_max_stack, (int32_t)max_stack);
    call1(vm, vm->f_set_interrupt, 1);

    vm->undefined_ptr = call0(vm, vm->f_undefined);
    vm->true_ptr = call0(vm, find_fn(vm, "qjs_get_true"));
    vm->false_ptr = call0(vm, find_fn(vm, "qjs_get_false"));
    vm->global_ptr = call0(vm, vm->f_get_global);

    // register bridge host function
    int32_t nptr = write_wasm_string(vm, "bridge");
    vm->bridge_ptr = call3(vm, vm->f_new_host_fn, nptr, (int32_t)strlen("bridge"), 0);
    wasm_free(vm, nptr);
    return vm;
}

const char *fxq_error(QJSVm *vm) { return vm ? vm->error : "no vm"; }
int fxq_read_mem(QJSVm *vm, int32_t ptr, int32_t len, char *out, int32_t cap) {
    refresh_mem(vm);
    if (len > cap - 1) len = cap - 1;
    if (len < 0) len = 0;
    memcpy(out, vm->mem + ptr, (size_t)len);
    out[len] = 0;
    return len;
}
// Creates a JS value from a UTF-8 string; returns wasm JSValue box ptr.
int32_t fxq_new_string(QJSVm *vm, const char *s) {
    int32_t p = write_wasm_string(vm, s ? s : "");
    int32_t v = call2(vm, vm->f_new_string, p, (int32_t)strlen(s ? s : ""));
    wasm_free(vm, p);
    return v;
}
int32_t fxq_new_number(QJSVm *vm, double n) {
    if (!vm->f_new_number) return 0;
    const void *argptrs[1] = { &n };
    if (m3_Call(vm->f_new_number, 1, argptrs)) { set_error(vm, "qjs_new_number failed"); return 0; }
    int32_t ret = 0;
    const void *out[1] = { &ret };
    m3_GetResults(vm->f_new_number, 1, out);
    refresh_mem(vm);
    return ret;
}
void fxq_free(QJSVm *vm, int32_t val) {
    if (vm && val) call1(vm, vm->f_free_value, val);
}
static int32_t get_prop(QJSVm *vm, int32_t obj, const char *name) {
    int32_t p = write_wasm_string(vm, name);
    int32_t v = call2(vm, vm->f_get_prop, obj, p);
    wasm_free(vm, p);
    if (call1(vm, vm->f_is_exception, v)) {
        int32_t exc = call0(vm, vm->f_get_exception);
        char *msg = js_value_to_string(vm, exc);
        set_error(vm, msg ? msg : "property access failed");
        free(msg);
        call1(vm, vm->f_free_value, exc);
        return 0;
    }
    return v;
}
static void set_prop_str(QJSVm *vm, int32_t obj, const char *name, const char *value) {
    int32_t np = write_wasm_string(vm, name);
    int32_t vp = fxq_new_string(vm, value);
    int32_t args[3] = { obj, np, vp };
    const void *argptrs[3] = { &args[0], &args[1], &args[2] };
    m3_Call(vm->f_set_prop, 3, argptrs);
    refresh_mem(vm);
    wasm_free(vm, np);
    call1(vm, vm->f_free_value, vp);
}
static int32_t call_js(QJSVm *vm, int32_t fn, int32_t thisVal, int argc, const int32_t *argv) {
    int32_t argvPtr = 0;
    if (argc > 0) {
        argvPtr = wasm_malloc(vm, (size_t)argc * 4);
        refresh_mem(vm);
        memcpy(vm->mem + argvPtr, argv, (size_t)argc * 4);
    }
    int32_t ret = call4(vm, vm->f_call, fn, thisVal, argc, argvPtr);
    if (argvPtr) wasm_free(vm, argvPtr);
    return ret;
}
static char *describe_exception_value(QJSVm *vm, int32_t exc) {
    // Serialize {name?, message, stack?} like vm.ts describeException.
    int32_t nameV = get_prop(vm, exc, "name");
    int32_t msgV = get_prop(vm, exc, "message");
    int32_t stackV = get_prop(vm, exc, "stack");
    char *name = nameV ? js_value_to_string(vm, nameV) : dup_str("");
    char *msg = msgV ? js_value_to_string(vm, msgV) : dup_str("");
    char *stack = stackV ? js_value_to_string(vm, stackV) : dup_str("");
    size_t cap = strlen(name) + strlen(msg) + strlen(stack) * 3 + 256;
    char *out = (char *)malloc(cap);
    // JSON-escape minimal
    char *p = out;
    p += sprintf(p, "{\"name\":\"");
    for (char *s = name; *s; s++) { if (*s == '"' || *s == '\\') *p++ = '\\'; *p++ = *s; }
    p += sprintf(p, "\",\"message\":\"");
    for (char *s = msg; *s; s++) {
        if (*s == '"' || *s == '\\') *p++ = '\\';
        else if (*s == '\n') { *p++ = '\\'; *p++ = 'n'; continue; }
        else if (*s == '\r') { *p++ = '\\'; *p++ = 'r'; continue; }
        else if (*s == '\t') { *p++ = '\\'; *p++ = 't'; continue; }
        *p++ = *s;
    }
    p += sprintf(p, "\",\"stack\":\"");
    for (char *s = stack; *s; s++) {
        if (*s == '"' || *s == '\\') *p++ = '\\';
        else if (*s == '\n') { *p++ = '\\'; *p++ = 'n'; continue; }
        else if (*s == '\r') { *p++ = '\\'; *p++ = 'r'; continue; }
        else if (*s == '\t') { *p++ = '\\'; *p++ = 't'; continue; }
        *p++ = *s;
    }
    sprintf(p, "\"}");
    free(name); free(msg); free(stack);
    if (nameV) call1(vm, vm->f_free_value, nameV);
    if (msgV) call1(vm, vm->f_free_value, msgV);
    if (stackV) call1(vm, vm->f_free_value, stackV);
    return out;
}

static uint32_t utf8_next(const unsigned char **pp, uint32_t *cp) {
    const unsigned char *p = *pp;
    uint32_t c = *p++;
    if (c >= 0xF0) {
        uint32_t b1 = *p++, b2 = *p++, b3 = *p++;
        c = ((c & 7) << 18) | ((b1 & 0x3F) << 12) | ((b2 & 0x3F) << 6) | (b3 & 0x3F);
    } else if (c >= 0xE0) {
        uint32_t b1 = *p++, b2 = *p++;
        c = ((c & 0xF) << 12) | ((b1 & 0x3F) << 6) | (b2 & 0x3F);
    } else if (c >= 0xC0) {
        uint32_t b1 = *p++;
        c = ((c & 0x1F) << 6) | (b1 & 0x3F);
    }
    *pp = p;
    *cp = c;
    return c;
}
static char *prelude_fingerprint(QJSVm *vm, const char *prelude, const char *qjsver) {
    uint32_t hash = 0x811c9dc5u;
    const unsigned char *p = (const unsigned char *)prelude;
    while (*p) {
        uint32_t cp = utf8_next(&p, &cp);
        if (cp <= 0xFFFF) { hash ^= cp; hash = (uint32_t)(hash * 0x01000193u); }
        else {
            uint32_t v = cp - 0x10000;
            hash ^= 0xD800 + (v >> 10); hash = (uint32_t)(hash * 0x01000193u);
            hash ^= 0xDC00 + (v & 0x3FF); hash = (uint32_t)(hash * 0x01000193u);
        }
    }
    char *fp = (char *)malloc(256);
    char heap[32]; char budget[32];
    if (vm->memory_limit > 0) snprintf(heap, sizeof(heap), "%lld", (long long)vm->memory_limit);
    else snprintf(heap, sizeof(heap), "none");
    if (vm->interrupt_budget > 0) snprintf(budget, sizeof(budget), "%lld", (long long)vm->interrupt_budget);
    else snprintf(budget, sizeof(budget), "none");
    snprintf(fp, 256, "quickjs-wasi 3.6.2, quickjs %s, prelude %08x, deterministic 1, stack %d, heap %s, budget %s",
             qjsver, hash, vm->max_stack, heap, budget);
    return fp;
}

static void drain_jobs(QJSVm *vm) {
    int jobs = 0;
    while (call0(vm, vm->f_is_job_pending)) {
        int32_t r = call0(vm, vm->f_exec_pending_job);
        if (r < 0) {
            QEvent *e = push_event(vm, 5);
            e->a = dup_str("Promise job failed");
            vm->finished = 1;
            return;
        }
        if (++jobs % 50 == 0 && vm->interrupt_budget > 0) {
            vm->polls++;
            if (vm->polls > vm->interrupt_budget) { vm->exhausted = 1; break; }
        }
    }
}

static char *dup_n(const uint8_t *p, size_t len) {
    char *s = (char *)malloc(len + 1);
    if (len) memcpy(s, p, len);
    s[len] = 0;
    return s;
}
int fxq_start(QJSVm *vm, const uint8_t *prelude_b, size_t prelude_len, const uint8_t *tools_b, size_t tools_len,
              const uint8_t *globals_b, size_t globals_len, const uint8_t *store_b, size_t store_len,
              const uint8_t *pending_b, size_t pending_len, const uint8_t *code_b, size_t code_len) {
    char *prelude = dup_n(prelude_b, prelude_len);
    char *tools_json = dup_n(tools_b, tools_len);
    char *globals_json = dup_n(globals_b, globals_len);
    char *store_json = dup_n(store_b, store_len);
    char *pending_json = dup_n(pending_b, pending_len);
    char *code = dup_n(code_b, code_len);

    // prelude eval
    int32_t pptr = write_wasm_string(vm, prelude);
    int32_t fptr = write_wasm_string(vm, "codemode-prelude.js");
    int32_t api = call4(vm, vm->f_eval, pptr, (int32_t)strlen(prelude), fptr, 0);
    wasm_free(vm, pptr);
    wasm_free(vm, fptr);
    if (call1(vm, vm->f_is_exception, api)) {
        int32_t exc = call0(vm, vm->f_get_exception);
        QEvent *e = push_event(vm, 5);
        e->a = describe_exception_value(vm, exc);
        call1(vm, vm->f_free_value, exc);
        set_error(vm, e->a);
        vm->finished = 1;
        return 0;
    }
    vm->api_ptr = api;
    int32_t a0 = call1(vm, vm->f_dup_value, vm->bridge_ptr);
    int32_t a1 = fxq_new_string(vm, tools_json ? tools_json : "[]");
    int32_t a2 = fxq_new_string(vm, globals_json ? globals_json : "[]");
    int32_t a3 = fxq_new_string(vm, store_json ? store_json : "{}");
    int32_t a4 = fxq_new_string(vm, pending_json ? pending_json : "[]");
    int32_t argv[5] = { a0, a1, a2, a3, a4 };
    int32_t prelude_ret = call_js(vm, api, vm->undefined_ptr, 5, argv);
    call1(vm, vm->f_free_value, a0);
    call1(vm, vm->f_free_value, a1);
    call1(vm, vm->f_free_value, a2);
    call1(vm, vm->f_free_value, a3);
    call1(vm, vm->f_free_value, a4);
    if (call1(vm, vm->f_is_exception, prelude_ret)) {
        int32_t exc = call0(vm, vm->f_get_exception);
        QEvent *e = push_event(vm, 5);
        e->a = describe_exception_value(vm, exc);
        call1(vm, vm->f_free_value, exc);
        set_error(vm, e->a);
        vm->finished = 1;
        return 0;
    }
    vm->api_ptr = prelude_ret;
    vm->settle_ptr = get_prop(vm, vm->api_ptr, "settle");
    vm->run_ptr = get_prop(vm, vm->api_ptr, "run");
    vm->stalled_ptr = get_prop(vm, vm->api_ptr, "stalled");

    if (vm->deterministic) {
        // started event
        int32_t verPtr = call0(vm, vm->f_version);
        refresh_mem(vm);
        const char *ver = verPtr ? (const char *)(vm->mem + verPtr) : "unknown";
        char *fp = prelude_fingerprint(vm, prelude, ver);
        QEvent *e = push_event(vm, 6);
        e->a = fp;
    }

    // eval "(async () => {...})"
    size_t clen = strlen(code) + 32;
    char *wrapped = (char *)malloc(clen);
    snprintf(wrapped, clen, "(async () => {%s\n})", code);
    int32_t cptr = write_wasm_string(vm, wrapped);
    int32_t fnptr = write_wasm_string(vm, "codemode.js");
    int32_t fn = call4(vm, vm->f_eval, cptr, (int32_t)strlen(wrapped), fnptr, 0);
    free(wrapped);
    wasm_free(vm, cptr);
    wasm_free(vm, fnptr);
    if (call1(vm, vm->f_is_exception, fn)) {
        int32_t exc = call0(vm, vm->f_get_exception);
        QEvent *e = push_event(vm, 4);
        e->ok = 0;
        e->a = describe_exception_value(vm, exc);
        e->b = dup_str("[]");
        call1(vm, vm->f_free_value, exc);
        vm->finished = 1;
        return 0;
    }
    int32_t rargs[1] = { fn };
    int32_t ignored = call_js(vm, vm->run_ptr, vm->api_ptr, 1, rargs);
    call1(vm, vm->f_free_value, ignored);
    call1(vm, vm->f_free_value, fn);
    drain_jobs(vm);
    check_timeout(vm);
    if (vm->deterministic && !vm->finished) {
        QEvent *e = push_event(vm, 7);
        e->i1 = 0;
        e->i2 = vm->issued;
    }
    free(prelude); free(tools_json); free(globals_json); free(store_json); free(pending_json); free(code);
    call1(vm, vm->f_free_value, api);
    return 1;
}

int fxq_settle(QJSVm *vm, int64_t id, int ok, const uint8_t *payload_b, size_t payload_len, int has_payload, const uint8_t *props_b, size_t props_len, int has_props, int64_t seq, double now) {
    char *payload = has_payload ? dup_n(payload_b, payload_len) : NULL;
    char *properties = has_props ? dup_n(props_b, props_len) : NULL;
    if (vm->finished) return 0;
    if (vm->deterministic) { vm->current_seq = seq; if (now == now && now > -1e300 && now < 1e300) { if (now > vm->now_ms) vm->now_ms = now; } }
    int32_t idv = fxq_new_number(vm, (double)id);
    int32_t okv = ok ? call1(vm, vm->f_dup_value, vm->true_ptr) : call1(vm, vm->f_dup_value, vm->false_ptr);
    int32_t pv = payload ? fxq_new_string(vm, payload) : call1(vm, vm->f_dup_value, vm->undefined_ptr);
    int32_t propsv = properties ? fxq_new_string(vm, properties) : call1(vm, vm->f_dup_value, vm->undefined_ptr);
    int32_t argv[4] = { idv, okv, pv, propsv };
    int32_t r = call_js(vm, vm->settle_ptr, vm->api_ptr, 4, argv);
    if (call1(vm, vm->f_is_exception, r)) {
        int32_t exc = call0(vm, vm->f_get_exception);
        QEvent *e = push_event(vm, 5);
        e->a = describe_exception_value(vm, exc);
        call1(vm, vm->f_free_value, exc);
        vm->finished = 1;
        call1(vm, vm->f_free_value, r);
        call1(vm, vm->f_free_value, idv); call1(vm, vm->f_free_value, okv); call1(vm, vm->f_free_value, pv); call1(vm, vm->f_free_value, propsv);
        free(payload); free(properties);
        return 0;
    }
    call1(vm, vm->f_free_value, r);
    call1(vm, vm->f_free_value, idv); call1(vm, vm->f_free_value, okv); call1(vm, vm->f_free_value, pv); call1(vm, vm->f_free_value, propsv);
    drain_jobs(vm);
    check_timeout(vm);
    if (!vm->finished) {
        int32_t sargs[1] = { vm->api_ptr };
        int32_t stalled = call_js(vm, vm->stalled_ptr, vm->undefined_ptr, 1, sargs);
        (void)stalled;
        if (vm->deterministic) {
            QEvent *e = push_event(vm, 7);
            e->i1 = seq;
            e->i2 = vm->issued;
        }
    }
    free(payload); free(properties);
    return 1;
}

int fxq_get_version(QJSVm *vm, uint8_t *out, size_t cap) {
    if (!vm || !vm->f_version) return 0;
    int32_t ptr = call0(vm, vm->f_version);
    if (!ptr) return 0;
    refresh_mem(vm);
    const char *s = (const char *)(vm->mem + ptr);
    size_t n = strlen(s);
    if (out && cap > 0) { size_t m = n < cap ? n : cap; memcpy(out, s, m); }
    return (int)n;
}
int fxq_error_copy(QJSVm *vm, uint8_t *out, size_t cap) {
    if (!vm) return 0;
    size_t n = strlen(vm->error);
    if (out && cap > 0) { size_t m = n < cap ? n : cap; memcpy(out, vm->error, m); }
    return (int)n;
}
static int copy_field(const char *s, uint8_t *out, size_t cap) {
    if (!s) s = "";
    size_t n = strlen(s);
    if (out && cap > 0) { size_t m = n < cap ? n : cap; memcpy(out, s, m); }
    return (int)n;
}
int fxq_copy_field(QJSVm *vm, int which, uint8_t *out, size_t cap) {
    if (!vm) return 0;
    if (which == 0) return copy_field(vm->error, out, cap);
    if (which == 4) {
        if (!vm->f_version) return 0;
        int32_t ptr = call0(vm, vm->f_version);
        if (!ptr) return 0;
        refresh_mem(vm);
        return copy_field((const char *)(vm->mem + ptr), out, cap);
    }
    QEvent *e = vm->head;
    if (!e) return 0;
    if (which == 1) return copy_field(e->a, out, cap);
    if (which == 2) return copy_field(e->b, out, cap);
    if (which == 3) return copy_field(e->c, out, cap);
    return 0;
}
int fxq_event_copy_a(QJSVm *vm, uint8_t *out, size_t cap) { return copy_field(vm && vm->head ? vm->head->a : NULL, out, cap); }
int fxq_event_copy_b(QJSVm *vm, uint8_t *out, size_t cap) { return copy_field(vm && vm->head ? vm->head->b : NULL, out, cap); }
int fxq_event_copy_c(QJSVm *vm, uint8_t *out, size_t cap) { return copy_field(vm && vm->head ? vm->head->c : NULL, out, cap); }
int fxq_event_type(QJSVm *vm) { return (vm && vm->head) ? vm->head->type : 0; }
int fxq_event_ok(QJSVm *vm) { return (vm && vm->head) ? vm->head->ok : 0; }
int64_t fxq_event_i1(QJSVm *vm) { return (vm && vm->head) ? vm->head->i1 : 0; }
int64_t fxq_event_i2(QJSVm *vm) { return (vm && vm->head) ? vm->head->i2 : 0; }
const char *fxq_event_a(QJSVm *vm) { return (vm && vm->head && vm->head->a) ? vm->head->a : ""; }
const char *fxq_event_b(QJSVm *vm) { return (vm && vm->head && vm->head->b) ? vm->head->b : ""; }
const char *fxq_event_c(QJSVm *vm) { return (vm && vm->head && vm->head->c) ? vm->head->c : ""; }
int fxq_event_has_c(QJSVm *vm) { return (vm && vm->head) ? vm->head->has_c : 0; }
void fxq_event_pop(QJSVm *vm) {
    if (!vm || !vm->head) return;
    QEvent *e = vm->head;
    vm->head = e->next;
    if (!vm->head) vm->tail = NULL;
    free(e->a); free(e->b); free(e->c); free(e->d);
    free(e);
}
int fxq_finished(QJSVm *vm) { return vm ? vm->finished : 1; }
int fxq_exhausted(QJSVm *vm) { return vm ? vm->exhausted : 0; }
int fxq_timed_out(QJSVm *vm) { return vm ? vm->timed_out : 0; }
void fxq_stop(QJSVm *vm) { if (vm) vm->stopped = 1; }
void fxq_destroy(QJSVm *vm) {
    if (!vm) return;
    while (vm->head) fxq_event_pop(vm);
    if (vm->runtime) m3_FreeRuntime(vm->runtime);
    if (vm->env) m3_FreeEnvironment(vm->env);
    free(vm->wasm_bytes);
    free(vm);
}


// ===========================================================================
// True OS-thread worker isolation: one pthread per worker session, driving the
// native QuickJS-WASI VM. The host thread sends start/settle commands and
// observes events through the exact protocol messages; a spinning script runs
// on the worker thread and is interrupted via an atomic shared stop flag.
// ===========================================================================

void fxq_worker_destroy(uint64_t handle);
typedef struct QWorker {
    pthread_mutex_t mu;
    pthread_cond_t cv;
    pthread_t thread;
    int has_req;
    int done_req;
    int shutdown;
    int op; // 1 create, 2 start, 3 settle
    QJSVm *vm;
    int start_result;
    // create params
    const uint8_t *path_b; size_t path_len;
    int deterministic;
    uint64_t seed;
    double started_at;
    int64_t memory_limit;
    int max_stack;
    int64_t interrupt_budget;
    int64_t timeout_ms;
    // start params
    const uint8_t *prelude_b; size_t prelude_len;
    const uint8_t *tools_b; size_t tools_len;
    const uint8_t *globals_b; size_t globals_len;
    const uint8_t *store_b; size_t store_len;
    const uint8_t *pending_b; size_t pending_len;
    const uint8_t *code_b; size_t code_len;
    // settle params
    int64_t id; int ok;
    const uint8_t *payload_b; size_t payload_len; int has_payload;
    const uint8_t *props_b; size_t props_len; int has_props;
    int64_t seq; double now;
    volatile int stop_flag;
    int finished, exhausted, timed_out;
    char error[2048];
} QWorker;

static void worker_set_error(QWorker *w, const char *msg) {
    snprintf(w->error, sizeof(w->error), "%s", msg ? msg : "");
}

static void *worker_thread_main(void *arg) {
    QWorker *w = (QWorker *)arg;
    for (;;) {
        pthread_mutex_lock(&w->mu);
        while (!w->has_req && !w->shutdown) pthread_cond_wait(&w->cv, &w->mu);
        if (w->shutdown && !w->has_req) { pthread_mutex_unlock(&w->mu); break; }
        int op = w->op;
        w->has_req = 0;
        pthread_mutex_unlock(&w->mu);

        if (op == 1) {
            QJSVm *vm = fxq_create(w->path_b, w->path_len, w->deterministic, w->seed, w->started_at,
                                   w->memory_limit, w->max_stack, w->interrupt_budget, w->timeout_ms);
            if (vm) vm->shared_stop = &w->stop_flag;
            w->vm = vm;
            w->start_result = vm ? 1 : 0;
            if (vm) snprintf(w->error, sizeof(w->error), "%s", vm->error);
        } else if (op == 2 && w->vm) {
            w->start_result = fxq_start(w->vm, w->prelude_b, w->prelude_len, w->tools_b, w->tools_len,
                                        w->globals_b, w->globals_len, w->store_b, w->store_len,
                                        w->pending_b, w->pending_len, w->code_b, w->code_len);
            w->finished = w->vm->finished; w->exhausted = w->vm->exhausted; w->timed_out = w->vm->timed_out;
            snprintf(w->error, sizeof(w->error), "%s", w->vm->error);
        } else if (op == 3 && w->vm) {
            w->ok = fxq_settle(w->vm, w->id, w->ok, w->payload_b, w->payload_len, w->has_payload,
                               w->props_b, w->props_len, w->has_props, w->seq, w->now);
            w->finished = w->vm->finished; w->exhausted = w->vm->exhausted; w->timed_out = w->vm->timed_out;
            snprintf(w->error, sizeof(w->error), "%s", w->vm->error);
        }

        pthread_mutex_lock(&w->mu);
        w->done_req = 1;
        pthread_cond_broadcast(&w->cv);
        pthread_mutex_unlock(&w->mu);
    }
    if (w->vm) fxq_destroy(w->vm);
    return NULL;
}

uint64_t fxq_worker_create(const uint8_t *path_b, size_t path_len, int deterministic, uint64_t seed, double started_at_ms,
                     int64_t memory_limit, int max_stack, int64_t interrupt_budget, int64_t timeout_ms) {
    QWorker *w = (QWorker *)calloc(1, sizeof(QWorker));
    if (!w) return 0;
    pthread_mutex_init(&w->mu, NULL);
    pthread_cond_init(&w->cv, NULL);
    w->path_b = path_b; w->path_len = path_len;
    w->deterministic = deterministic; w->seed = seed; w->started_at = started_at_ms;
    w->memory_limit = memory_limit; w->max_stack = max_stack;
    w->interrupt_budget = interrupt_budget; w->timeout_ms = timeout_ms;
    if (pthread_create(&w->thread, NULL, worker_thread_main, w) != 0) {
        pthread_mutex_destroy(&w->mu); pthread_cond_destroy(&w->cv); free(w); return 0;
    }
    pthread_mutex_lock(&w->mu);
    w->op = 1; w->has_req = 1; w->done_req = 0;
    pthread_cond_broadcast(&w->cv);
    while (!w->done_req) pthread_cond_wait(&w->cv, &w->mu);
    int ok = w->start_result;
    pthread_mutex_unlock(&w->mu);
    if (!ok) { fxq_worker_destroy((uint64_t)(uintptr_t)w); return 0; }
    return (uint64_t)(uintptr_t)w;
}

int fxq_worker_start(uint64_t handle, const uint8_t *prelude_b, size_t prelude_len,
               const uint8_t *tools_b, size_t tools_len, const uint8_t *globals_b, size_t globals_len,
               const uint8_t *store_b, size_t store_len, const uint8_t *pending_b, size_t pending_len,
               const uint8_t *code_b, size_t code_len) {
    QWorker *w = (QWorker *)(uintptr_t)handle;
    if (!w) return 0;
    pthread_mutex_lock(&w->mu);
    w->prelude_b = prelude_b; w->prelude_len = prelude_len;
    w->tools_b = tools_b; w->tools_len = tools_len;
    w->globals_b = globals_b; w->globals_len = globals_len;
    w->store_b = store_b; w->store_len = store_len;
    w->pending_b = pending_b; w->pending_len = pending_len;
    w->code_b = code_b; w->code_len = code_len;
    w->op = 2; w->has_req = 1; w->done_req = 0;
    pthread_cond_broadcast(&w->cv);
    while (!w->done_req) pthread_cond_wait(&w->cv, &w->mu);
    int r = w->start_result;
    pthread_mutex_unlock(&w->mu);
    return r;
}

int fxq_worker_settle(uint64_t handle, int64_t id, int ok, const uint8_t *payload_b, size_t payload_len, int has_payload,
                const uint8_t *props_b, size_t props_len, int has_props, int64_t seq, double now) {
    QWorker *w = (QWorker *)(uintptr_t)handle;
    if (!w) return 0;
    pthread_mutex_lock(&w->mu);
    w->id = id; w->ok = ok;
    w->payload_b = payload_b; w->payload_len = payload_len; w->has_payload = has_payload;
    w->props_b = props_b; w->props_len = props_len; w->has_props = has_props;
    w->seq = seq; w->now = now;
    w->op = 3; w->has_req = 1; w->done_req = 0;
    pthread_cond_broadcast(&w->cv);
    while (!w->done_req) pthread_cond_wait(&w->cv, &w->mu);
    int r = w->ok;
    pthread_mutex_unlock(&w->mu);
    return r;
}

int fxq_worker_copy_event(uint64_t handle, int which, uint8_t *out, size_t cap) {
    QWorker *w = (QWorker *)(uintptr_t)handle;
    if (!w) return 0;
    if (which == 0) return copy_field(w->error, out, cap);
    if (!w->vm) return 0;
    if (which == 4) return fxq_copy_field(w->vm, 4, out, cap);
    QEvent *e = w->vm->head;
    if (!e) return 0;
    if (which == 1) return copy_field(e->a, out, cap);
    if (which == 2) return copy_field(e->b, out, cap);
    if (which == 3) return copy_field(e->c, out, cap);
    return 0;
}
int fxq_worker_event_type(uint64_t handle) { QWorker *w = (QWorker *)(uintptr_t)handle; return (w && w->vm && w->vm->head) ? w->vm->head->type : 0; }
int fxq_worker_event_ok(uint64_t handle) { QWorker *w = (QWorker *)(uintptr_t)handle; return (w && w->vm && w->vm->head) ? w->vm->head->ok : 0; }
int64_t fxq_worker_event_i1(uint64_t handle) { QWorker *w = (QWorker *)(uintptr_t)handle; return (w && w->vm && w->vm->head) ? w->vm->head->i1 : 0; }
int64_t fxq_worker_event_i2(uint64_t handle) { QWorker *w = (QWorker *)(uintptr_t)handle; return (w && w->vm && w->vm->head) ? w->vm->head->i2 : 0; }
int fxq_worker_event_has_c(uint64_t handle) { QWorker *w = (QWorker *)(uintptr_t)handle; return (w && w->vm && w->vm->head) ? w->vm->head->has_c : 0; }
void fxq_worker_event_pop(uint64_t handle) { QWorker *w = (QWorker *)(uintptr_t)handle; if (w && w->vm) fxq_event_pop(w->vm); }
int fxq_worker_finished(uint64_t handle) { QWorker *w = (QWorker *)(uintptr_t)handle; return w ? w->finished : 1; }
int fxq_worker_exhausted(uint64_t handle) { QWorker *w = (QWorker *)(uintptr_t)handle; return w ? w->exhausted : 0; }
int fxq_worker_timed_out(uint64_t handle) { QWorker *w = (QWorker *)(uintptr_t)handle; return w ? w->timed_out : 0; }
void fxq_worker_stop(uint64_t handle) { QWorker *w = (QWorker *)(uintptr_t)handle; if (w) { __atomic_store_n(&w->stop_flag, 1, __ATOMIC_RELAXED); if (w->vm) w->vm->stopped = 1; } }
uint64_t fxq_worker_thread_id(uint64_t handle) { QWorker *w = (QWorker *)(uintptr_t)handle; if (!w) return 0; return (uint64_t)w->thread; }
void fxq_worker_destroy(uint64_t handle) {
    QWorker *w = (QWorker *)(uintptr_t)handle;
    if (!w) return;
    __atomic_store_n(&w->stop_flag, 1, __ATOMIC_RELAXED);
    if (w->vm) w->vm->stopped = 1;
    pthread_mutex_lock(&w->mu);
    w->shutdown = 1;
    pthread_cond_broadcast(&w->cv);
    pthread_mutex_unlock(&w->mu);
    pthread_join(w->thread, NULL);
    pthread_mutex_destroy(&w->mu);
    pthread_cond_destroy(&w->cv);
    free(w);
}
