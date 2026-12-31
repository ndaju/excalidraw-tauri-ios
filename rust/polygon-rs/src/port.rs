//! The Rust port of `packages/math/src/polygon.ts`.

#![forbid(unsafe_code)]

use std::f64::consts::PI;

use serde_json::Value;

use crate::js;

const PRECISION: f64 = 10e-5;

/// Reads property `"0"` or `"1"` (or `idx` 0/1) on a JS value, throwing `TypeError` on null/undefined.
fn js_index(val: &Value, idx: usize) -> Result<Value, String> {
    if val.is_null() || js::is_undefined(val) {
        return Err(format!(
            "TypeError: Cannot read properties of {} (reading '{idx}')",
            if val.is_null() { "null" } else { "undefined" }
        ));
    }
    match val {
        Value::Array(arr) => Ok(arr.get(idx).cloned().unwrap_or_else(js::undefined)),
        Value::String(s) => Ok(s
            .encode_utf16()
            .nth(idx)
            .and_then(|u| String::from_utf16(&[u]).ok())
            .map(Value::String)
            .unwrap_or_else(js::undefined)),
        Value::Object(obj) => {
            if let Some(raw) = obj.get("$utf16").and_then(|v| v.as_array())
                && obj.len() == 1
            {
                return Ok(raw
                    .get(idx)
                    .and_then(|u| u.as_u64())
                    .and_then(|u| u16::try_from(u).ok())
                    .map(|u| js::utf16_string(&[u]))
                    .unwrap_or_else(js::undefined));
            }
            if obj.len() == 1 && obj.contains_key("$num") {
                return Ok(js::undefined());
            }
            let key = idx.to_string();
            Ok(obj.get(&key).cloned().unwrap_or_else(js::undefined))
        }
        _ => Ok(js::undefined()),
    }
}

/// Reads the `[0]` and `[1]` elements via JS destructuring `[x, y] = val`.
/// Throws `TypeError` if `val` is not iterable (only Arrays and Strings are iterable here).
fn js_destructure_pair(val: &Value) -> Result<(Value, Value), String> {
    match val {
        Value::Array(arr) => Ok((
            arr.first().cloned().unwrap_or_else(js::undefined),
            arr.get(1).cloned().unwrap_or_else(js::undefined),
        )),
        Value::String(s) => {
            let units: Vec<u16> = s.encode_utf16().collect();
            let mut chars = String::from_utf16_lossy(&units).chars().collect::<Vec<_>>();
            // Note: JS string iterator iterates Unicode code points, not UTF-16 code units.
            let mut it = s.chars();
            let _ = &mut chars;
            let first = it
                .next()
                .map(|c| Value::String(c.to_string()))
                .unwrap_or_else(js::undefined);
            let second = it
                .next()
                .map(|c| Value::String(c.to_string()))
                .unwrap_or_else(js::undefined);
            Ok((first, second))
        }
        Value::Object(obj) if obj.len() == 1 && obj.contains_key("$utf16") => {
            let first = js_index(val, 0)?;
            let second = js_index(val, 1)?;
            Ok((first, second))
        }
        _ => Err("TypeError: value is not iterable".to_string()),
    }
}

/// Converts a JS value to `f64` following ECMAScript `ToNumber` semantics.
fn js_to_number(val: &Value) -> f64 {
    if let Some(n) = js::as_number(val) {
        return n;
    }
    if js::is_undefined(val) {
        return f64::NAN;
    }
    match val {
        Value::Null => 0.0,
        Value::Bool(b) => {
            if *b {
                1.0
            } else {
                0.0
            }
        }
        Value::String(s) => parse_js_number_str(s),
        Value::Array(arr) => match arr.len() {
            0 => 0.0,
            1 => {
                if arr[0].is_null() || js::is_undefined(&arr[0]) {
                    0.0
                } else {
                    js_to_number(&arr[0])
                }
            }
            _ => f64::NAN,
        },
        Value::Object(_) => f64::NAN,
        Value::Number(n) => n.as_f64().unwrap_or(f64::NAN),
    }
}

fn parse_js_number_str(s: &str) -> f64 {
    let trimmed = s.trim();
    if trimmed.is_empty() {
        return 0.0;
    }
    match trimmed {
        "Infinity" | "+Infinity" => f64::INFINITY,
        "-Infinity" => f64::NEG_INFINITY,
        _ => {
            if let Some(hex) = trimmed
                .strip_prefix("0x")
                .or_else(|| trimmed.strip_prefix("0X"))
            {
                return u64::from_str_radix(hex, 16)
                    .map(|v| v as f64)
                    .unwrap_or(f64::NAN);
            }
            if let Some(bin) = trimmed
                .strip_prefix("0b")
                .or_else(|| trimmed.strip_prefix("0B"))
            {
                return u64::from_str_radix(bin, 2)
                    .map(|v| v as f64)
                    .unwrap_or(f64::NAN);
            }
            if let Some(oct) = trimmed
                .strip_prefix("0o")
                .or_else(|| trimmed.strip_prefix("0O"))
            {
                return u64::from_str_radix(oct, 8)
                    .map(|v| v as f64)
                    .unwrap_or(f64::NAN);
            }
            // Reject Rust-only strings like "inf", "NaN" lowercase, or trailing underscores.
            if trimmed.eq_ignore_ascii_case("inf")
                || trimmed.eq_ignore_ascii_case("+inf")
                || trimmed.eq_ignore_ascii_case("-inf")
                || trimmed.eq_ignore_ascii_case("nan")
                || trimmed.contains('_')
            {
                return f64::NAN;
            }
            trimmed.parse::<f64>().unwrap_or(f64::NAN)
        }
    }
}

/// JS abstract relational comparison `a < b` (handles strings vs numbers).
fn js_lt(a: &Value, b: &Value) -> bool {
    if let (Value::String(sa), Value::String(sb)) = (a, b) {
        return sa.encode_utf16().lt(sb.encode_utf16());
    }
    js_to_number(a) < js_to_number(b)
}

fn js_gt(a: &Value, b: &Value) -> bool {
    js_lt(b, a)
}

fn js_le(a: &Value, b: &Value) -> bool {
    if let (Value::String(sa), Value::String(sb)) = (a, b) {
        return sa.encode_utf16().le(sb.encode_utf16());
    }
    js_to_number(a) <= js_to_number(b)
}

/// JS strict equality `a === b` for values parsed from JSON.
fn js_strict_eq(a: &Value, b: &Value) -> bool {
    if let (Some(na), Some(nb)) = (js::as_number(a), js::as_number(b)) {
        return na == nb;
    }
    if js::is_undefined(a) && js::is_undefined(b) {
        return true;
    }
    match (a, b) {
        (Value::Null, Value::Null) => true,
        (Value::Bool(x), Value::Bool(y)) => x == y,
        (Value::String(x), Value::String(y)) => x == y,
        // Arrays/objects from JSON deserialization are distinct heap allocations.
        _ => false,
    }
}

fn points_equal_val(a: &Value, b: &Value, tolerance: f64) -> Result<bool, String> {
    let ax = js_to_number(&js_index(a, 0)?);
    let bx = js_to_number(&js_index(b, 0)?);
    if (ax - bx).abs().partial_cmp(&tolerance) != Some(std::cmp::Ordering::Less) {
        return Ok(false);
    }
    let ay = js_to_number(&js_index(a, 1)?);
    let by = js_to_number(&js_index(b, 1)?);
    Ok((ay - by).abs() < tolerance)
}

fn js_length(val: &Value) -> Result<usize, String> {
    if val.is_null() || js::is_undefined(val) {
        return Err(format!(
            "TypeError: Cannot read properties of {} (reading 'length')",
            if val.is_null() { "null" } else { "undefined" }
        ));
    }
    Ok(match val {
        Value::Array(arr) => arr.len(),
        Value::String(s) => s.encode_utf16().count(),
        Value::Object(obj) => {
            if let Some(raw) = obj.get("$utf16").and_then(|v| v.as_array())
                && obj.len() == 1
            {
                return Ok(raw.len());
            }
            obj.get("length")
                .map(js_to_number)
                .filter(|n| n.is_finite() && *n >= 0.0)
                .map(|n| n as usize)
                .unwrap_or(0)
        }
        _ => 0,
    })
}

fn js_array_like_to_vec(val: &Value, _fn_name: &str) -> Result<Vec<Value>, String> {
    let len = js_length(val)?;
    let mut out = Vec::with_capacity(len);
    for i in 0..len {
        out.push(js_index(val, i)?);
    }
    Ok(out)
}

fn js_spread_array(val: &Value) -> Result<Vec<Value>, String> {
    match val {
        Value::Array(arr) => Ok(arr.clone()),
        Value::String(s) => Ok(s.chars().map(|c| Value::String(c.to_string())).collect()),
        Value::Object(obj) if obj.len() == 1 && obj.contains_key("$utf16") => {
            js_array_like_to_vec(val, "spread")
        }
        _ => Err("TypeError: value is not iterable".to_string()),
    }
}

fn v8_sort<T>(items: &mut [T], mut compare: impl FnMut(&T, &T) -> f64) {
    let n = items.len();
    if n < 2 {
        return;
    }
    if n >= 64 {
        items.sort_by(|a, b| {
            compare(a, b)
                .partial_cmp(&0.0)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        return;
    }
    let mut run = 2;
    let descending = compare(&items[1], &items[0]) < 0.0;
    while run < n {
        let order = compare(&items[run], &items[run - 1]);
        if descending {
            if order.partial_cmp(&0.0) != Some(std::cmp::Ordering::Less) {
                break;
            }
        } else if order < 0.0 {
            break;
        }
        run += 1;
    }
    if descending {
        items[..run].reverse();
    }
    for start in run..n {
        let (mut left, mut right) = (0, start);
        while left < right {
            let mid = left + ((right - left) >> 1);
            if compare(&items[start], &items[mid]) < 0.0 {
                right = mid;
            } else {
                left = mid + 1;
            }
        }
        items[left..=start].rotate_right(1);
    }
}

fn polygon_is_closed_slice(poly: &[Value], tolerance: f64) -> Result<bool, String> {
    let first = poly.first().cloned().unwrap_or_else(js::undefined);
    let last = poly.last().cloned().unwrap_or_else(js::undefined);
    points_equal_val(&first, &last, tolerance)
}

fn polygon_close_slice(poly: Vec<Value>) -> Result<Vec<Value>, String> {
    if polygon_is_closed_slice(&poly, PRECISION)? {
        Ok(poly)
    } else {
        let mut out = poly;
        let first = out.first().cloned().unwrap_or_else(js::undefined);
        out.push(first);
        Ok(out)
    }
}

fn normalize_turn(angle: f64) -> f64 {
    let mut a = angle;
    if !a.is_finite() {
        return a;
    }
    while a > PI {
        a -= 2.0 * PI;
    }
    while a < -PI {
        a += 2.0 * PI;
    }
    a
}

/// Port of `polygonFromPoints` (`packages/math/src/polygon.ts:12`).
pub fn polygon_from_points(points: Value) -> Result<Value, String> {
    let poly = js_array_like_to_vec(&points, "polygonFromPoints")?;
    Ok(Value::Array(polygon_close_slice(poly)?))
}

/// Port of `polygonIncludesPoint` (`packages/math/src/polygon.ts:18`).
pub fn polygon_includes_point(point: Value, polygon: Value) -> Result<Value, String> {
    let x_val = js_index(&point, 0)?;
    let y_val = js_index(&point, 1)?;
    let x = js_to_number(&x_val);
    let y = js_to_number(&y_val);

    let poly_len = js_length(&polygon)?;

    let mut inside = false;
    if poly_len > 0 {
        let mut j = poly_len - 1;
        for i in 0..poly_len {
            let pi = js_index(&polygon, i)?;
            let pj = js_index(&polygon, j)?;

            let xi_val = js_index(&pi, 0)?;
            let yi_val = js_index(&pi, 1)?;
            let xj_val = js_index(&pj, 0)?;
            let yj_val = js_index(&pj, 1)?;

            let cond_y = (js_gt(&yi_val, &y_val) && js_le(&yj_val, &y_val))
                || (js_le(&yi_val, &y_val) && js_gt(&yj_val, &y_val));
            if cond_y {
                let xi = js_to_number(&xi_val);
                let yi = js_to_number(&yi_val);
                let xj = js_to_number(&xj_val);
                let yj = js_to_number(&yj_val);
                if x < ((xj - xi) * (y - yi)) / (yj - yi) + xi {
                    inside = !inside;
                }
            }
            j = i;
        }
    }

    Ok(Value::Bool(inside))
}

/// Port of `polygonIncludesPointNonZero` (`packages/math/src/polygon.ts:43`).
pub fn polygon_includes_point_non_zero(point: Value, polygon: Value) -> Result<bool, String> {
    let (x_val, y_val) = js_destructure_pair(&point)?;
    let x = js_to_number(&x_val);
    let y = js_to_number(&y_val);
    let mut winding_number: i64 = 0;

    let poly_len = js_length(&polygon)?;
    for i in 0..poly_len {
        let j = (i + 1) % poly_len;
        let pi = js_index(&polygon, i)?;
        let pj = js_index(&polygon, j)?;
        let (xi_val, yi_val) = js_destructure_pair(&pi)?;
        let (xj_val, yj_val) = js_destructure_pair(&pj)?;

        let xi = js_to_number(&xi_val);
        let yi = js_to_number(&yi_val);
        let xj = js_to_number(&xj_val);
        let yj = js_to_number(&yj_val);

        if js_le(&yi_val, &y_val) {
            if js_gt(&yj_val, &y_val) && (xj - xi) * (y - yi) - (x - xi) * (yj - yi) > 0.0 {
                winding_number += 1;
            }
        } else if js_le(&yj_val, &y_val) && (xj - xi) * (y - yi) - (x - xi) * (yj - yi) < 0.0 {
            winding_number -= 1;
        }
    }

    Ok(winding_number != 0)
}

/// Port of `polygonIsClosed` (`packages/math/src/polygon.ts:79`).
pub fn polygon_is_closed(polygon: Value, tolerance: Option<f64>) -> Result<Value, String> {
    let tol = tolerance.unwrap_or(PRECISION);
    let len = js_length(&polygon)?;
    let first = js_index(&polygon, 0)?;
    let last = if len == 0 {
        js::undefined()
    } else {
        js_index(&polygon, len - 1)?
    };
    Ok(Value::Bool(points_equal_val(&first, &last, tol)?))
}

/// Port of `polygonSignedArea` (`packages/math/src/polygon.ts:92`).
pub fn polygon_signed_area(polygon: Value, tolerance: Option<f64>) -> Result<f64, String> {
    let tol = tolerance.unwrap_or(PRECISION);
    let len = js_length(&polygon)?;
    let first = js_index(&polygon, 0)?;
    let last = if len == 0 {
        js::undefined()
    } else {
        js_index(&polygon, len - 1)?
    };
    let closed = points_equal_val(&first, &last, tol)?;
    let pts_len = if closed && len > 0 { len - 1 } else { len };

    let mut sum = 0.0;
    if pts_len > 0 {
        let mut j = pts_len - 1;
        for i in 0..pts_len {
            let pi = js_index(&polygon, i)?;
            let pj = js_index(&polygon, j)?;
            let px_j = js_to_number(&js_index(&pj, 0)?);
            let py_i = js_to_number(&js_index(&pi, 1)?);
            let px_i = js_to_number(&js_index(&pi, 0)?);
            let py_j = js_to_number(&js_index(&pj, 1)?);
            sum += px_j * py_i - px_i * py_j;
            j = i;
        }
    }
    Ok(sum / 2.0)
}

/// Port of `polygonArea` (`packages/math/src/polygon.ts:106`).
pub fn polygon_area(polygon: Value, tolerance: Option<f64>) -> Result<f64, String> {
    Ok(polygon_signed_area(polygon, tolerance)?.abs())
}

fn point_xy(p: &Value) -> Result<(f64, f64), String> {
    let x = js_to_number(&js_index(p, 0)?);
    let y = js_to_number(&js_index(p, 1)?);
    Ok((x, y))
}

fn cross_2d(o: &Value, a: &Value, b: &Value) -> Result<f64, String> {
    let (ox, oy) = point_xy(o)?;
    let (ax, ay) = point_xy(a)?;
    let (bx, by) = point_xy(b)?;
    Ok((ax - ox) * (by - oy) - (ay - oy) * (bx - ox))
}

fn half_chain(pts: &[Value]) -> Result<Vec<Value>, String> {
    let mut chain: Vec<Value> = Vec::with_capacity(pts.len());
    for p in pts {
        while chain.len() >= 2
            && cross_2d(&chain[chain.len() - 2], &chain[chain.len() - 1], p)? <= 0.0
        {
            chain.pop();
        }
        chain.push(p.clone());
    }
    chain.pop();
    Ok(chain)
}

/// Port of `convexHull` (`packages/math/src/polygon.ts:119`).
pub fn convex_hull(points: Value) -> Result<Vec<Value>, String> {
    let pts = js_spread_array(&points)?;
    if pts.len() < 3 {
        return Ok(pts);
    }

    let mut sorted = pts.clone();
    let mut sort_err: Option<String> = None;
    v8_sort(&mut sorted, |a, b| {
        if sort_err.is_some() {
            return 0.0;
        }
        let a0 = match js_index(a, 0) {
            Ok(v) => v,
            Err(e) => {
                sort_err = Some(e);
                return 0.0;
            }
        };
        let b0 = match js_index(b, 0) {
            Ok(v) => v,
            Err(e) => {
                sort_err = Some(e);
                return 0.0;
            }
        };
        if js_strict_eq(&a0, &b0) {
            let a1 = match js_index(a, 1) {
                Ok(v) => v,
                Err(e) => {
                    sort_err = Some(e);
                    return 0.0;
                }
            };
            let b1 = match js_index(b, 1) {
                Ok(v) => v,
                Err(e) => {
                    sort_err = Some(e);
                    return 0.0;
                }
            };
            js_to_number(&a1) - js_to_number(&b1)
        } else {
            js_to_number(&a0) - js_to_number(&b0)
        }
    });
    if let Some(e) = sort_err {
        return Err(e);
    }

    let mut hull = half_chain(&sorted)?;
    sorted.reverse();
    hull.extend(half_chain(&sorted)?);

    if hull.len() >= 3 { Ok(hull) } else { Ok(pts) }
}

fn turn_at(polygon: &[Value], i: usize) -> Result<f64, String> {
    let n = polygon.len();
    let prev = &polygon[(i + n - 1) % n];
    let curr = &polygon[i];
    let next = &polygon[(i + 1) % n];

    let (px, py) = point_xy(prev)?;
    let (cx, cy) = point_xy(curr)?;
    let (nx, ny) = point_xy(next)?;

    let in_angle = libm::atan2(cy - py, cx - px);
    let out_angle = libm::atan2(ny - cy, nx - cx);
    Ok(normalize_turn(out_angle - in_angle).abs())
}

/// Port of `simplifyConvexPolygon` (`packages/math/src/polygon.ts:162`).
pub fn simplify_convex_polygon(polygon: Value, angle_threshold: f64) -> Result<Vec<Value>, String> {
    let len = js_length(&polygon)?;
    if len < 3 {
        return js_spread_array(&polygon);
    }
    let mut pts = Vec::with_capacity(len);
    for i in 0..len {
        pts.push(js_index(&polygon, i)?);
    }

    let mut start = 0usize;
    let mut best_turn = turn_at(&pts, 0)?;
    for i in 1..len {
        let t = turn_at(&pts, i)?;
        if t > best_turn {
            start = i;
            best_turn = t;
        }
    }

    let mut simplified: Vec<Value> = Vec::new();
    let mut accumulated = 0.0;
    for k in 0..len {
        let i = (start + k) % len;
        accumulated += turn_at(&pts, i)?;
        if accumulated >= angle_threshold {
            simplified.push(pts[i].clone());
            accumulated = 0.0;
        }
    }

    if simplified.len() >= 3 {
        Ok(simplified)
    } else {
        js_spread_array(&polygon)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn pt(x: f64, y: f64) -> Value {
        json!([x, y])
    }

    #[test]
    fn polygon_close_and_is_closed() {
        let sq = json!([[0, 0], [10, 0], [10, 10], [0, 10]]);
        assert_eq!(polygon_is_closed(sq.clone(), None).unwrap(), json!(false));
        let closed = polygon_from_points(sq).unwrap();
        let arr = closed.as_array().unwrap();
        assert_eq!(arr.len(), 5);
        assert_eq!(arr[4], json!([0, 0]));
        assert_eq!(
            polygon_is_closed(Value::Array(arr.clone()), None).unwrap(),
            json!(true)
        );
    }

    #[test]
    fn area_and_signed_area() {
        let sq = json!([[0, 0], [10, 0], [10, 10], [0, 10]]);
        assert_eq!(polygon_signed_area(sq.clone(), None).unwrap(), 100.0);
        assert_eq!(polygon_area(sq.clone(), None).unwrap(), 100.0);
        let rev = Value::Array(sq.as_array().unwrap().iter().cloned().rev().collect());
        assert_eq!(polygon_signed_area(rev.clone(), None).unwrap(), -100.0);
        assert_eq!(polygon_area(rev, None).unwrap(), 100.0);
    }

    #[test]
    fn point_inclusion_even_odd_and_non_zero() {
        let sq = json!([[0, 0], [10, 0], [10, 10], [0, 10]]);
        assert_eq!(
            polygon_includes_point(pt(5.0, 5.0), sq.clone()).unwrap(),
            json!(true)
        );
        assert_eq!(
            polygon_includes_point(pt(15.0, 5.0), sq.clone()).unwrap(),
            json!(false)
        );
        assert!(polygon_includes_point_non_zero(pt(5.0, 5.0), sq.clone()).unwrap());
        assert!(!polygon_includes_point_non_zero(pt(15.0, 5.0), sq).unwrap());
    }

    #[test]
    fn convex_hull_and_simplify() {
        let pts = json!([[0, 0], [10, 0], [10, 10], [0, 10], [5, 5], [5, 0],]);
        let hull = convex_hull(pts).unwrap();
        assert_eq!(hull.len(), 4);

        let wobbly = Value::Array(
            convex_hull(json!([
                [0, 0],
                [10, 0],
                [10, 10],
                [0, 10],
                [5, -0.2],
                [10.2, 5],
                [5, 10.2],
                [-0.2, 5],
            ]))
            .unwrap(),
        );
        let simplified = simplify_convex_polygon(wobbly, 25.0 * PI / 180.0).unwrap();
        assert_eq!(simplified.len(), 4);
    }

    #[test]
    fn empty_polygon_throws_type_error() {
        assert!(polygon_is_closed(json!([]), None).is_err());
        assert!(polygon_area(json!([]), None).is_err());
    }
}
