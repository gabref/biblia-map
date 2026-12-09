use std::collections::BTreeMap;

use super::{Context, MetaLayer, context::Links};
use crate::{
   compiled::{Confidence, Journey, Leg, Position, Route},
   raw,
};

type Coordinates<'a> = BTreeMap<&'a str, Position>;

pub(super) fn journeys(ctx: &Context) -> Vec<Journey> {
   let coordinates: Coordinates = ctx
      .parsed
      .places
      .iter()
      .flat_map(|file| &file.data.places)
      .filter(|place| ctx.has(place.id.get_ref()))
      .filter_map(|place| Some((place.id.get_ref().as_str(), [place.lon?, place.lat?])))
      .collect();
   let mut journeys = Vec::new();
   for file in &ctx.parsed.journeys {
      for journey in &file.data.journeys {
         let id = journey.id.get_ref();
         if !ctx.has(id) {
            continue;
         }
         let mut links = Links::default();
         let chain = [journey.into(), (&file.data.defaults).into()];
         let people = ctx.list(journey.people.iter(), &mut links);
         let mut legs = Vec::with_capacity(journey.legs.len());
         for leg in &journey.legs {
            // Inherited travellers were already counted at the journey level.
            let travellers = if leg.people.is_some() {
               ctx.list(ctx.leg_travellers(journey, leg).iter(), &mut links)
            } else {
               people.clone()
            };
            legs.push(compile_leg(
               ctx,
               leg,
               travellers,
               chain,
               &coordinates,
               &mut links,
            ));
         }
         let stops = std::iter::once(legs[0].from.clone())
            .chain(legs.iter().map(|leg| leg.to.clone()))
            .collect();
         journeys.push(Journey {
            id: id.clone(),
            title: ctx.text(&journey.title),
            people,
            when: ctx.when(&journey.when),
            color: ctx.journey_color(id),
            importance: journey.importance.unwrap_or_default(),
            stops,
            distance_km: legs.iter().map(|leg| leg.distance_km).sum(),
            legs,
            refs: ctx.refs(&journey.refs),
            meta: ctx.meta(&chain, &links),
         });
      }
   }
   journeys
}

fn sub_layer(confidence: Option<Confidence>, sources: &raw::Sources) -> MetaLayer<'_> {
   MetaLayer {
      confidence,
      sources,
      review: None,
      reviewed_by: None,
      contributed_by: &[],
   }
}

fn compile_leg(
   ctx: &Context,
   leg: &raw::Leg,
   people: Vec<String>,
   [journey, defaults]: [MetaLayer; 2],
   coordinates: &Coordinates,
   links: &mut Links,
) -> Leg {
   let layer = sub_layer(leg.confidence, &leg.sources);
   let (confidence, sources) = ctx.sub_meta(&[layer, journey, defaults]);
   let route = leg.route.as_ref().map(|route| {
      let (confidence, sources) = ctx.sub_meta(&[
         sub_layer(route.confidence, &route.sources),
         layer,
         journey,
         defaults,
      ]);
      Route {
         points: route.points.clone(),
         confidence,
         sources,
      }
   });
   let via = ctx.list(leg.via.iter(), links);
   let path = coordinates
      .get(leg.from.as_str())
      .zip(coordinates.get(leg.to.as_str()))
      .map(|(&from, &to)| {
         let mut path = vec![from];
         if let Some(route) = &route {
            path.extend_from_slice(&route.points);
         } else {
            path.extend(via.iter().filter_map(|id| coordinates.get(id.as_str())));
         }
         path.push(to);
         path
      });
   Leg {
      from: leg.from.clone(),
      to: leg.to.clone(),
      by: leg.by,
      when: leg.when.as_ref().map(|when| ctx.when(when)),
      days: leg.days,
      people,
      via,
      supposed: route.is_some() && path.is_some(),
      distance_km: path.as_deref().map(distance_km),
      route,
      path,
      refs: ctx.refs(&leg.refs),
      label: leg.label.as_ref().map(|label| ctx.text(label)),
      confidence,
      sources,
   }
}

fn distance_km(path: &[Position]) -> u32 {
   const EARTH_RADIUS_KM: f64 = 6371.0088;
   let km = path
      .windows(2)
      .map(|pair| {
         let [lon1, lat1] = pair[0].map(f64::to_radians);
         let [lon2, lat2] = pair[1].map(f64::to_radians);
         let haversine = ((lat2 - lat1) / 2.).sin().powi(2)
            + lat1.cos() * lat2.cos() * ((lon2 - lon1) / 2.).sin().powi(2);
         2. * EARTH_RADIUS_KM * haversine.clamp(0., 1.).sqrt().asin()
      })
      .sum::<f64>();
   km.round() as u32
}
