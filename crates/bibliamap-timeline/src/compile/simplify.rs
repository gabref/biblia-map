use crate::{compiled::Position, geo::Ring};

fn distance_squared(a: Position, b: Position) -> f64 {
   (a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2)
}

fn segment_distance_squared(p: Position, a: Position, b: Position) -> f64 {
   let length = distance_squared(a, b);
   if length == 0.0 {
      return distance_squared(p, a);
   }
   let dx = b[0] - a[0];
   let dy = b[1] - a[1];
   let t = (((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length).clamp(0.0, 1.0);
   distance_squared(p, [a[0] + t * dx, a[1] + t * dy])
}

pub(super) fn douglas_peucker(points: &[Position], tolerance: f64) -> Ring {
   if points.len() <= 2 {
      return points.to_vec();
   }
   let last = points.len() - 1;
   let mut keep = vec![false; points.len()];
   keep[0] = true;
   keep[last] = true;
   let mut segments = vec![(0, last)];
   while let Some((start, end)) = segments.pop() {
      let mut max_distance = tolerance * tolerance;
      let mut split = None;
      for i in start + 1..end {
         let distance = segment_distance_squared(points[i], points[start], points[end]);
         if distance > max_distance {
            max_distance = distance;
            split = Some(i);
         }
      }
      if let Some(i) = split {
         keep[i] = true;
         segments.extend([(start, i), (i, end)]);
      }
   }
   points
      .iter()
      .zip(keep)
      .filter_map(|(&p, keep)| keep.then_some(p))
      .collect()
}

// Only the first three or four unique positions matter for the contract's thresholds.
pub(super) fn has_distinct(points: &[Position], minimum: usize) -> bool {
   let mut distinct = Vec::with_capacity(minimum);
   for point in points {
      if !distinct.contains(&point) {
         distinct.push(point);
         if distinct.len() == minimum {
            return true;
         }
      }
   }
   false
}

pub(super) fn ring(points: &[Position]) -> Ring {
   let mut open = points;
   while open.len() > 1 && open.last() == open.first() {
      open = &open[..open.len() - 1];
   }
   let mut result = open.to_vec();
   if has_distinct(open, 4) {
      // A closed path needs two distinct endpoints for Douglas–Peucker.
      let first = open[0];
      let mut split = 0;
      let mut farthest = 0.0;
      for (i, &point) in open.iter().enumerate().skip(1) {
         let distance = distance_squared(point, first);
         if distance > farthest {
            split = i;
            farthest = distance;
         }
      }
      let mut simplified = douglas_peucker(&open[..=split], 0.005);
      result.push(first);
      let back = douglas_peucker(&result[split..], 0.005);
      result.pop();
      simplified.extend_from_slice(&back[1..back.len() - 1]);
      if has_distinct(&simplified, 4) {
         result = simplified;
      }
   }
   for position in &mut result {
      *position = position.map(|x| (x * 1000.).round() / 1000. + 0.0);
   }
   result.dedup();
   if result.len() > 1 && result.last() == result.first() {
      result.pop();
   }
   result
}

// The rounded coordinates are on a thousandth-degree grid. Use that grid for
// the shoelace sum so floating-point cancellation cannot change its sign.
pub(super) fn rounded_area_twice(ring: &[Position]) -> i128 {
   let grid = |point: &Position| point.map(|x| (x * 1000.).round() as i128);
   ring
      .iter()
      .map(grid)
      .zip(ring.iter().cycle().skip(1).map(grid))
      .map(|(a, b)| a[0] * b[1] - a[1] * b[0])
      .sum()
}

#[cfg(test)]
mod tests {
   use super::*;

   #[test]
   fn drops_points_within_tolerance() {
      let points = [
         [0., 0.],
         [1., 0.004],
         [2., 0.],
         [2., 1.],
         [0., 1.],
         [0., 0.],
      ];
      assert_eq!(ring(&points), [[0., 0.], [2., 0.], [2., 1.], [0., 1.]]);
      let beyond_endpoint = [[0., 0.], [-1., 0.], [1., 0.]];
      assert_eq!(douglas_peucker(&beyond_endpoint, 0.005), beyond_endpoint);
   }

   #[test]
   fn a_triangle_is_kept_as_written() {
      let triangle = [[0., 0.], [0.002, 0.], [0., 0.002]];
      assert_eq!(ring(&triangle), triangle);
   }

   #[test]
   fn restores_the_original_if_simplification_would_leave_three_points() {
      let points = [[0., 0.], [0.5, 0.001], [1., 0.], [0., 1.]];
      assert_eq!(ring(&points), points);
   }

   #[test]
   fn rounding_removes_duplicates_and_negative_zero() {
      let points = [
         [-0.0001, 0.],
         [0.0001, 0.],
         [1., 0.],
         [0., 1.],
         [0., 0.0001],
      ];
      let result = ring(&points);
      assert_eq!(result, [[0., 0.], [1., 0.], [0., 1.]]);
      assert!(result[0][0].is_sign_positive());
   }
}
