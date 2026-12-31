//! JS bindings for `packages/math/src/polygon.ts`: generated from the signatures in `port.rs` by rust-anything.
//! Regenerate with `rust-anything refresh` after changing them.

use napi_derive::napi;

pub mod js;
pub mod port;
pub mod wire;

#[allow(unused_imports)]
use serde_json::Value;
pub mod utf16;

fn panic_message(payload: &(dyn std::any::Any + Send)) -> String {
    payload
        .downcast_ref::<&str>()
        .map(|s| (*s).to_string())
        .or_else(|| payload.downcast_ref::<String>().cloned())
        .unwrap_or_else(|| "unknown panic".into())
}

#[allow(dead_code)]
fn run<T>(f: impl FnOnce() -> Result<T, String>) -> napi::Result<T> {
    match std::panic::catch_unwind(std::panic::AssertUnwindSafe(f)) {
        Ok(result) => result.map_err(napi::Error::from_reason),
        Err(payload) => Err(napi::Error::from_reason(format!(
            "Rust panic: {}",
            panic_message(&*payload)
        ))),
    }
}

/// `polygonFromPoints`.
#[napi(js_name = "polygonFromPoints")]
pub fn polygon_from_points(points: String) -> napi::Result<String> {
    run(move || {
        let points = crate::js::from_json(&points)?;
        let out = port::polygon_from_points(points)?;
        crate::js::to_json(&out)
    })
}

/// `polygonIncludesPoint`.
#[napi(js_name = "polygonIncludesPoint")]
pub fn polygon_includes_point(point: String, polygon: String) -> napi::Result<String> {
    run(move || {
        let point = crate::js::from_json(&point)?;
        let polygon = crate::js::from_json(&polygon)?;
        let out = port::polygon_includes_point(point, polygon)?;
        crate::js::to_json(&out)
    })
}

/// `polygonIncludesPointNonZero`.
#[napi(js_name = "polygonIncludesPointNonZero")]
pub fn polygon_includes_point_non_zero(point: String, polygon: String) -> napi::Result<bool> {
    run(move || {
        let point = crate::js::from_json(&point)?;
        let polygon = crate::js::from_json(&polygon)?;
        let out = port::polygon_includes_point_non_zero(point, polygon)?;
        Ok(out)
    })
}

/// `polygonIsClosed`.
#[napi(js_name = "polygonIsClosed")]
pub fn polygon_is_closed(polygon: String, tolerance: Option<f64>) -> napi::Result<String> {
    run(move || {
        let polygon = crate::js::from_json(&polygon)?;
        let out = port::polygon_is_closed(polygon, tolerance)?;
        crate::js::to_json(&out)
    })
}

/// `polygonSignedArea`.
#[napi(js_name = "polygonSignedArea")]
pub fn polygon_signed_area(polygon: String, tolerance: Option<f64>) -> napi::Result<f64> {
    run(move || {
        let polygon = crate::js::from_json(&polygon)?;
        let out = port::polygon_signed_area(polygon, tolerance)?;
        Ok(out)
    })
}

/// `polygonArea`.
#[napi(js_name = "polygonArea")]
pub fn polygon_area(polygon: String, tolerance: Option<f64>) -> napi::Result<f64> {
    run(move || {
        let polygon = crate::js::from_json(&polygon)?;
        let out = port::polygon_area(polygon, tolerance)?;
        Ok(out)
    })
}

/// `convexHull`.
#[napi(js_name = "convexHull")]
pub fn convex_hull(points: String) -> napi::Result<String> {
    run(move || {
        let points = crate::js::from_json(&points)?;
        let out = port::convex_hull(points)?;
        crate::js::to_json(&out)
    })
}

/// `simplifyConvexPolygon`.
#[napi(js_name = "simplifyConvexPolygon")]
pub fn simplify_convex_polygon(polygon: String, angle_threshold: f64) -> napi::Result<String> {
    run(move || {
        let polygon = crate::js::from_json(&polygon)?;
        let out = port::simplify_convex_polygon(polygon, angle_threshold)?;
        crate::js::to_json(&out)
    })
}

// ---- the binary wire ------------------------------------------------------------------------

type WireBuffers = (
    napi::bindgen_prelude::Uint8Array,
    napi::bindgen_prelude::Uint8Array,
    napi::bindgen_prelude::Uint32Array,
);

thread_local! {
    static WIRE: std::cell::RefCell<Option<WireBuffers>> = const { std::cell::RefCell::new(None) };
    static PENDING: std::cell::RefCell<Vec<u8>> = const { std::cell::RefCell::new(Vec::new()) };
    static SCRATCH: std::cell::RefCell<Vec<u8>> = const { std::cell::RefCell::new(Vec::new()) };
}

/// Registers the argument, result and argument-length buffers `index.cjs` uses.
#[napi(js_name = "rustAnythingWireInit")]
pub fn rust_anything_wire_init(
    input: napi::bindgen_prelude::Uint8Array,
    output: napi::bindgen_prelude::Uint8Array,
    len: napi::bindgen_prelude::Uint32Array,
) {
    WIRE.with(|w| *w.borrow_mut() = Some((input, output, len)));
}

/// Copies a result that did not fit into the (now larger) result buffer.
#[napi(js_name = "rustAnythingWireFlush")]
pub fn rust_anything_wire_flush() -> f64 {
    let bytes = PENDING.with(|p| std::mem::take(&mut *p.borrow_mut()));
    WIRE.with(|w| {
        let mut w = w.borrow_mut();
        let Some((_, output, _)) = w.as_mut() else {
            return -1.0;
        };
        // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
        let out = unsafe { output.as_mut() };
        let n = bytes.len().min(out.len());
        out[..n].copy_from_slice(&bytes[..n]);
        n as f64
    })
}

/// Reads the argument bytes (`wLen[0]` of them), runs `f`, and writes its result; a negative
/// return is the size of a result that did not fit, kept for `rustAnythingWireFlush`.
fn wire_io(
    f: impl FnOnce(&mut wire::Reader, &mut wire::Writer) -> Result<(), String>,
) -> napi::Result<f64> {
    WIRE.with(|cell| {
        let mut guard = cell.borrow_mut();
        let Some((input, output, len)) = guard.as_mut() else {
            return Err(napi::Error::from_reason(
                "rust-anything: the wire buffers are not registered",
            ));
        };
        let len = (len.first().copied().unwrap_or(0) as usize).min(input.len());
        let mut w = wire::Writer(SCRATCH.with(|s| std::mem::take(&mut *s.borrow_mut())));
        w.0.clear();
        let result = run(|| f(&mut wire::Reader::new(&input[..len]), &mut w));
        let keep = |w: wire::Writer| SCRATCH.with(|s| *s.borrow_mut() = w.0);
        match result {
            // A result of another shape than the TS type: JS runs the call through JSON.
            Err(e) if e.reason.starts_with(wire::MISMATCH) => {
                keep(w);
                return Ok(f64::NAN);
            }
            Err(e) => {
                keep(w);
                let mut m = wire::Writer::default();
                m.string16(&e.reason);
                // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
                let out = unsafe { output.as_mut() };
                if m.0.len() > out.len() {
                    return Err(e);
                }
                out[..m.0.len()].copy_from_slice(&m.0);
                return Ok(f64::INFINITY);
            }
            Ok(()) => {}
        }
        // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
        let out = unsafe { output.as_mut() };
        let n = w.0.len();
        if n > out.len() {
            PENDING.with(|p| *p.borrow_mut() = w.0);
            return Ok(-(n as f64));
        }
        out[..n].copy_from_slice(&w.0);
        keep(w);
        Ok(n as f64)
    })
}

static S_POLYGON_FROM_POINTS_0: wire::Schema = wire::Schema::Dyn;
static S_POLYGON_FROM_POINTS_OUT: wire::Schema = wire::Schema::Dyn;

/// `polygonFromPoints` over the binary wire.
#[napi(js_name = "polygonFromPointsWire")]
pub fn polygon_from_points_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let points: Value = wire::read_value(r, &S_POLYGON_FROM_POINTS_0)?;
        let out = &port::polygon_from_points(points)?;
        wire::write_value(w, out, &S_POLYGON_FROM_POINTS_OUT)?;
        Ok(())
    })
}

static S_POLYGON_INCLUDES_POINT_0: wire::Schema = wire::Schema::Dyn;
static S_POLYGON_INCLUDES_POINT_1: wire::Schema = wire::Schema::Dyn;
static S_POLYGON_INCLUDES_POINT_OUT: wire::Schema = wire::Schema::Dyn;

/// `polygonIncludesPoint` over the binary wire.
#[napi(js_name = "polygonIncludesPointWire")]
pub fn polygon_includes_point_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let point: Value = wire::read_value(r, &S_POLYGON_INCLUDES_POINT_0)?;
        let polygon: Value = wire::read_value(r, &S_POLYGON_INCLUDES_POINT_1)?;
        let out = &port::polygon_includes_point(point, polygon)?;
        wire::write_value(w, out, &S_POLYGON_INCLUDES_POINT_OUT)?;
        Ok(())
    })
}

static S_POLYGON_INCLUDES_POINT_NON_ZERO_0: wire::Schema = wire::Schema::Dyn;
static S_POLYGON_INCLUDES_POINT_NON_ZERO_1: wire::Schema = wire::Schema::Dyn;

/// `polygonIncludesPointNonZero` over the binary wire.
#[napi(js_name = "polygonIncludesPointNonZeroWire")]
pub fn polygon_includes_point_non_zero_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let point: Value = wire::read_value(r, &S_POLYGON_INCLUDES_POINT_NON_ZERO_0)?;
        let polygon: Value = wire::read_value(r, &S_POLYGON_INCLUDES_POINT_NON_ZERO_1)?;
        let out = &port::polygon_includes_point_non_zero(point, polygon)?;
        w.bool(*out);
        Ok(())
    })
}

static S_POLYGON_IS_CLOSED_0: wire::Schema = wire::Schema::Dyn;
static S_POLYGON_IS_CLOSED_OUT: wire::Schema = wire::Schema::Dyn;

/// `polygonIsClosed` over the binary wire.
#[napi(js_name = "polygonIsClosedWire")]
pub fn polygon_is_closed_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let polygon: Value = wire::read_value(r, &S_POLYGON_IS_CLOSED_0)?;
        let tolerance: Option<f64> = r.opt_js(|r| r.f64())?;
        let out = &port::polygon_is_closed(polygon, tolerance)?;
        wire::write_value(w, out, &S_POLYGON_IS_CLOSED_OUT)?;
        Ok(())
    })
}

static S_POLYGON_SIGNED_AREA_0: wire::Schema = wire::Schema::Dyn;

/// `polygonSignedArea` over the binary wire.
#[napi(js_name = "polygonSignedAreaWire")]
pub fn polygon_signed_area_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let polygon: Value = wire::read_value(r, &S_POLYGON_SIGNED_AREA_0)?;
        let tolerance: Option<f64> = r.opt_js(|r| r.f64())?;
        let out = &port::polygon_signed_area(polygon, tolerance)?;
        w.f64(*out);
        Ok(())
    })
}

static S_POLYGON_AREA_0: wire::Schema = wire::Schema::Dyn;

/// `polygonArea` over the binary wire.
#[napi(js_name = "polygonAreaWire")]
pub fn polygon_area_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let polygon: Value = wire::read_value(r, &S_POLYGON_AREA_0)?;
        let tolerance: Option<f64> = r.opt_js(|r| r.f64())?;
        let out = &port::polygon_area(polygon, tolerance)?;
        w.f64(*out);
        Ok(())
    })
}

static S_CONVEX_HULL_0: wire::Schema = wire::Schema::Dyn;
static S_CONVEX_HULL_OUT: wire::Schema = wire::Schema::List(&wire::Schema::Dyn);

/// `convexHull` over the binary wire.
#[napi(js_name = "convexHullWire")]
pub fn convex_hull_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let points: Value = wire::read_value(r, &S_CONVEX_HULL_0)?;
        let out = &port::convex_hull(points)?;
        w.tag(1);
        w.count(out.len());
        for x0 in out.iter() {
            wire::write_value(w, x0, S_CONVEX_HULL_OUT.inner())?;
        }
        Ok(())
    })
}

static S_SIMPLIFY_CONVEX_POLYGON_0: wire::Schema = wire::Schema::Dyn;
static S_SIMPLIFY_CONVEX_POLYGON_OUT: wire::Schema = wire::Schema::List(&wire::Schema::Dyn);

/// `simplifyConvexPolygon` over the binary wire.
#[napi(js_name = "simplifyConvexPolygonWire")]
pub fn simplify_convex_polygon_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let polygon: Value = wire::read_value(r, &S_SIMPLIFY_CONVEX_POLYGON_0)?;
        let angle_threshold: f64 = r.f64()?;
        let out = &port::simplify_convex_polygon(polygon, angle_threshold)?;
        w.tag(1);
        w.count(out.len());
        for x0 in out.iter() {
            wire::write_value(w, x0, S_SIMPLIFY_CONVEX_POLYGON_OUT.inner())?;
        }
        Ok(())
    })
}
